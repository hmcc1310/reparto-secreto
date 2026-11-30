// ===================== SECRET MISSIONS V4 — pantallas =====================

// ---------- identidad ----------
const URLQ = new URLSearchParams(location.search);
const AS = URLQ.get("as") && URLQ.get("code") ? { code: URLQ.get("code").toUpperCase(), pid: URLQ.get("as") } : null;
const myPlayer = () => AS || ls.get("sm-player");
const myHost = () => ls.get("sm-host");
const asLink = (code, pid) => location.pathname + "?code=" + encodeURIComponent(code) + "&as=" + encodeURIComponent(pid);

const RES_TXT = { completada: "Completada", descubierta: "Descubierta", cambiada: "Cambiada", abandonada: "Abandonada", cancelada: "Cancelada", expirada: "Tiempo agotado", interferida: "Cambiada por Interferencia",
  "acusación correcta": "Acusación correcta", "acusación incorrecta": "Acusación incorrecta", "acusación ambigua": "Acusación ambigua", ajuste: "Ajuste del Game Master", cómplice: "Cómplice involuntario", compra: "Compra", caja: "Caja misteriosa", evento: "Evento",
  infracción: "Sanción pública", "actividad ganada": "Actividad ganada", "actividad perdida": "Actividad perdida" };
const KIND_TXT = { ind: "Individual", ind2: "Misión extra", coop: "Cooperativa", spec: "Especial", acc: "Acusación", adj: "Ajuste", shop: "Black Market", evt: "Evento", pub: "Regla/título", act: "Actividad" };
const hhmm = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// ---------- ventanas ----------
function modal(title, body, buttons) {
  $$(".modal").forEach(x => x.remove());
  const d = document.createElement("div"); d.className = "modal"; d.setAttribute("role", "alertdialog");
  d.innerHTML = `<div class="box"><h2>${title}</h2><div class="mbody">${body}</div><div class="row end">${buttons.map((b, i) => `<button type="button" data-b="${i}" class="${b.primary ? "primary" : ""}">${b.label}</button>`).join("")}</div></div>`;
  $$("[data-b]", d).forEach(el => el.onclick = () => {
    const pick = $$("[data-pick]", d).find(x => x.checked), vals = {}; $$("[data-mv]", d).forEach(x => vals[x.dataset.mv] = x.value);
    const f = buttons[+el.dataset.b].fn; if (f && f(pick && pick.value, vals) === false) return; d.remove(); setTimeout(() => window.dispatchEvent(new Event("sm-modal-closed")), 50); });
  document.body.appendChild(d);
}
const missionCard = (g, m, extra = "", opts = {}) => { if (!m) return ""; const t = ptype(g, m.id);
  const stamp = m.type === "coop" ? "Cooperativa" : m.type === "spec" ? "Especial" : opts.slot === "ind2" ? "Misión extra" : "Individual";
  const obj = m.type === "coop" && m.common && opts.role != null ? `<b>Objetivo común:</b> ${esc(m.common)}` : esc(m.obj);
  return `<div class="mcard ${m.type}"><div class="mhead"><span class="stamp">${stamp}</span><span class="pts">${m.pts} pts · ${missionCr(m)} cr</span></div>
  <h3>${esc(m.name)}</h3>${extra}<p class="obj">${obj}</p>${opts.param ? `<p class="role"><b>Dato del Game Master:</b> ${esc(opts.param)}</p>` : ""}
  <p class="meta"><b>${TYPE_TXT[t]}${t === "bonus" ? ` (+${stealthOf(m) || 50})` : ""}:</b> ${TYPE_HELP[t]}${opts.bonusLost ? " <b>(Ya perdiste el bono.)</b>" : ""}${m.direct && DIRECT_TXT[m.direct] ? ` ${DIRECT_TXT[m.direct]}` : ""}${m.freeSkip ? " Puedes cambiarla gratis." : ""}</p></div>`; };

// ---------- inputs que no se borran al refrescar ----------
const drafts = {}, openSet = new Set(), closedSet = new Set();
function keepInputs(root, fn) {
  $$("[data-keep]", root).forEach(el => { if (!el.dataset.reset) drafts[el.id] = el.type === "checkbox" || el.type === "radio" ? el.checked : el.value; });
  const focus = document.activeElement && document.activeElement.id;
  fn();
  $$("[data-keep]", root).forEach(el => { const ck = el.type === "checkbox" || el.type === "radio";
    if (drafts[el.id] != null) { if (ck) el.checked = drafts[el.id]; else el.value = drafts[el.id]; }
    const save = () => { delete el.dataset.reset; drafts[el.id] = ck ? el.checked : el.value; }; el.addEventListener("input", save); el.addEventListener("change", save); });
  $$("details[data-k]", root).forEach(d => { if (openSet.has(d.dataset.k)) d.open = true; else if (closedSet.has(d.dataset.k)) d.open = false; d.addEventListener("toggle", () => { const was = openSet.has(d.dataset.k); if (d.open) { openSet.add(d.dataset.k); closedSet.delete(d.dataset.k); } else { openSet.delete(d.dataset.k); closedSet.add(d.dataset.k); } if (d.dataset.lazy && d.open && !was) window.dispatchEvent(new Event("sm-rerender")); }); });
  if (focus && $("#" + focus)) $("#" + focus).focus();
}
// Olvida lo escrito: el campo vuelve a su valor original en el siguiente pintado (o queda vacío si es de texto libre).
const clearDrafts = (...ids) => ids.forEach(i => { delete drafts[i]; const el = document.getElementById(i); if (el && el.dataset.keep != null) { el.dataset.reset = "1"; if (el.type !== "checkbox" && el.type !== "radio" && el.tagName !== "SELECT" && !el.dataset.cfg && !/^(pr|lm|bw|bx)-/.test(i)) el.value = ""; } });

// ---------- navegación ----------
let unsubs = [];
const app = () => $("#app");
function go(fn, ...a) { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; window.scrollTo(0, 0); fn(...a); }
const demoNote = () => api.demo ? `<p class="demo">Modo de prueba: todo se guarda solo en este navegador.</p>` : "";


// ---------- guía para invitados ----------
// Se adapta a los módulos activos de la partida (sin partida, muestra todo).
function howtoHTML(g) {
  const on = k => !g || modOn(g, k), iv = g ? ((cfg(g, "rules.vis") || {}).interval || 5) : 5;
  const sec = (t, b) => `<div class="howto"><b>${t}</b><p>${b}</p></div>`;
  return [
    sec("🎯 La idea", "Cada quien recibe <b>misiones secretas</b> en su celular. Cúmplelas durante la fiesta sin que nadie se dé cuenta. Gana quien junte más <b>puntos</b>."),
    on("secret") && sec("🕵️ Tus misiones", "Siempre tienes una <b>individual</b>. A veces te llega una <b>invitación a cooperativa</b> (con otros, es voluntaria) o una <b>especial</b> con reloj. Cuando la logres, toca <b>✅ La completé</b> y el Game Master la valida."),
    on("secret") && sec("🔄 Cambiar de misión", "Tienes 3 cambios gratis; después cuesta 25 puntos. Si te falta material o te incomoda, toca <b>No puedo hacerla</b> y el Game Master te la cambia sin castigo."),
    on("secret") && sec("🛡️ ¿Y si me descubren?", "<b>Infiltración:</b> si te descubren, pierdes 50 y se cancela. <b>Protegida:</b> no pierdes nada. <b>Bonificación:</b> si nadie te descubre, ganas puntos extra."),
    on("acc") && sec("🔎 Acusar", "¿Sospechas de alguien? Escribe <b>cuál crees que es su misión</b> (no basta con «está haciendo algo raro»). Si aciertas ganas puntos; si fallas no pierdes nada, pero gastas uno de tus 5 intentos. Nadie sabe quién lo acusó."),
    on("shop") && sec("🛒 Créditos y Black Market", "Ganas créditos con cada misión. Úsalos en la tienda para comprar ventajas (inmunidad, cambios, cajas sorpresa…). Los créditos no cuentan para ganar."),
    on("rules") && sec("📜 Reglas para todos", `De vez en cuando aparece una <b>regla global</b> (ej. «nadie puede decir sí»). Al principio se ve unos segundos; luego se oculta y puedes <b>consultarla cada ${iv} minutos</b> en la sección <b>Público</b>. Si ves a alguien romperla, toca <b>🚨 Reportar</b>.`),
    on("master") && sec("👑 Títulos", "Algunos jugadores reciben un <b>título público</b> con un poder especial durante unos minutos (por ejemplo, prohibir una palabra). Lo ves en <b>Público</b>."),
    on("act") && sec("🎲 Actividades", "El Game Master puede lanzar mini juegos rápidos para todos. Ganar o perder da o quita puntos."),
    sec("🤫 Consejo", "No enseñes tu pantalla. Si te llega un aviso, léelo con discreción.")
  ].filter(Boolean).join("");
}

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
        <label>Tipo de velada (preset)<select id="gmPreset">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join("")}${(ls.get("sm-presets") || []).map((p, i) => `<option value="u${i}">⭐ ${esc(p.name)}</option>`).join("")}</select></label>
        <p class="err" id="cErr"></p><button class="wide" type="submit">Crear partida nueva</button></form>
      <details><summary>Recuperar mi panel en otro celular</summary>
        <form id="rec" class="row"><input id="rCode" maxlength="4" placeholder="Código" style="text-transform:uppercase;flex:1"><input id="rPin" type="tel" maxlength="4" placeholder="PIN" style="flex:1"><button type="submit">Recuperar</button></form><p class="err" id="rErr"></p></details>
    </div>
    <details class="panel"><summary>📖 Cómo se juega</summary>${howtoHTML(null)}</details>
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
    const pk = $("#gmPreset").value, preset = pk[0] === "u" ? (ls.get("sm-presets") || [])[+pk.slice(1)] : PRESETS[pk];
    let code; for (let i = 0; i < 8; i++) { code = newCode(); if (!(await api.getGame(GID(code)))) break; }
    await api.createGame(GID(code), { kind: "sm", v: 4, hostPin: pin, createdAt: Date.now(), status: "lobby", autoAssign: true, paused: false, coopAuto: true, specAuto: true,
      used: [], custom: [], coops: [], types: {}, shop: {}, boxPrice: 30, events: [], discovered: [], bonusLost: [], interfered: [], phase: "cualquiera",
      mods: { ...MOD_DEFAULT, ...((preset && preset.mods) || {}) }, modPause: {}, cfg: (preset && preset.cfg) || {}, preset: (preset && preset.name) || "", rules: [], masters: [], ruleSeq: 0 });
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
    const btn = $("#f [type=submit]"); if (btn.disabled) return; btn.disabled = true;
    try {
      const r = await joinOnce(GID(code), name, () => newPlayer(name));
      if (r.dup) return $("#err").textContent = "Ese nombre ya está. Si eres tú, tócalo arriba; si no, usa otro (por ejemplo, con tu apellido).";
      ls.set("sm-player", { code, pid: r.pid }); go(mainView);
    } finally { btn.disabled = false; } };
}

// ---------- pequeños ayudantes de formularios ----------
const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(label)}</option>`;
const numIn = (id, val, w = 64, extra = "") => `<input id="${id}" data-keep type="tel" inputmode="numeric" value="${esc(val)}" style="width:${w}px" ${extra}>`;
const cfgNum = (g, path, label, w = 64) => `<label class="small">${label}<input id="cf-${path.replace(/\./g, "-")}" data-cfg="${path}" data-kind="num" data-keep type="tel" inputmode="numeric" value="${esc(cfg(g, path))}" style="width:${w}px"></label>`;
const cfgSel = (g, path, label, opts) => `<label class="small">${label}<select id="cf-${path.replace(/\./g, "-")}" data-cfg="${path}" data-kind="sel" data-keep>${opts.map(([v, l]) => opt(v, l, cfg(g, path))).join("")}</select></label>`;
const cfgBool = (g, path, label) => `<label class="check small"><input type="checkbox" id="cf-${path.replace(/\./g, "-")}" data-cfg="${path}" data-kind="bool" data-keep ${cfg(g, path) ? "checked" : ""}><span>${label}</span></label>`;
const T = (endsAt, g) => `<span class="timer" data-ends="${endsAt}">${fmtT(secsLeft(endsAt, frozenNow(g)))}</span>`;

// ---------- vista principal ----------
function mainView() {
  const ps = myPlayer(); if (!ps) return go(home);
  const code = ps.code, hs = myHost(), isGM = !AS && hs && hs.code === code;
  // Solo un aparato dirige (asigna, vence tiempos, mueve bots). Si se apaga, otro toma el turno.
  // Se usa un contador de latidos en vez de la hora, para no depender de que los relojes de los aparatos coincidan.
  const DEV = (() => { try { let d = sessionStorage.getItem("sm-dev"); if (!d) { d = rid(10); sessionStorage.setItem("sm-dev", d); } return d; } catch (e) { return rid(10); } })(), BEAT = 15000, STALE = 45000; let leader = false, leaseSeen = { beat: null, at: 0 }, leaseBusy = false, leaseLast = 0;
  const leaseTick = async (force = false) => {
    if (!isGM || leaseBusy || (!force && Date.now() - leaseLast < BEAT)) return; leaseBusy = true; leaseLast = Date.now();
    try {
      const r = await api.lease(GID(code) + "-lease", cur => {
        if (!cur || cur.dev === DEV || force) return { dev: DEV, beat: ((cur && cur.beat) || 0) + 1, createdAt: (cur && cur.createdAt) || Date.now() };
        if (leaseSeen.beat !== cur.beat) { leaseSeen = { beat: cur.beat, at: Date.now() }; return null; }
        return Date.now() - leaseSeen.at > STALE ? { dev: DEV, beat: (cur.beat || 0) + 1, createdAt: cur.createdAt || Date.now() } : null; });
      const was = leader; leader = r.won; if (was !== leader && ld.g && ld.p) render();
    } catch (e) { console.error(e); } finally { leaseBusy = false; }
  };
  let g = null, players = [], me = null, ld = { g: false, p: false }, tab = (isGM && ls.get("sm-tab")) || "me", gsub = ls.get("sm-gsub") || "reqs", showPts = false, lastSig = "";
  const P = id => players.find(p => p.id === id);
  const nameOf = id => (P(id) || {}).name || "?";
  const render = () => {
    if (!ld.g || !ld.p) return;
    if (!g) { if (!AS) ls.set("sm-player", null); return go(home, "Esa partida ya no existe."); }
    me = P(ps.pid);
    if (!me) { if (!AS) ls.set("sm-player", null); return go(home, "Ya no estás en esa partida."); }
    lastSig = visSig();
    try { paint(); } catch (e) { console.error(e); app().innerHTML = `<div class="narrow"><div class="panel"><h2>No pude abrir esta partida</h2><p class="muted">Probablemente se creó con una versión anterior de la app. Crea una partida nueva desde Inicio.</p><button class="primary" id="home">← Inicio</button></div></div>`; $("#home").onclick = () => go(home); }
  };
  const paint = () => {
    keepInputs(app(), () => {
      app().innerHTML = `<div class="narrow">
        <div class="topbar"><button class="ghost" id="home">← Inicio</button><span class="eyebrow">Operación ${esc(code)}</span></div>
        ${AS ? `<p class="botnote">🤖 Estás jugando como <b>${esc(me.name)}</b> (simulador).</p>` : ""}
        ${demoNote()}${gPaused(g) ? `<p class="pausebar">⏸ Partida en pausa: los relojes están detenidos.</p>` : ""}${isClosing(g) ? `<p class="pausebar">🏁 La partida está cerrando: el Game Master revisa las últimas solicitudes.</p>` : ""}${eventsBanner()}
        ${isGM ? `<div class="tabs"><button type="button" data-tab="me" class="${tab === "me" ? "on" : ""}">Mi expediente</button><button type="button" data-tab="gm" class="${tab === "gm" ? "on" : ""}">Game Master${pendingCount() ? ` · ${pendingCount()}` : ""}</button></div>` : ""}
        ${g.status === "done" ? resultsHTML() : tab === "gm" && isGM ? gmHTML() : playerHTML()}
      </div>`;
    });
    $("#home").onclick = () => go(home);
    $$("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; ls.set("sm-tab", tab); render(); });
    if (g.status !== "done") { if (tab === "gm" && isGM) bindGM(); else bindPlayer(); }
    const sc = $("#statsCsv"); if (sc) sc.onclick = downloadStats;
    const ro = $("#reopen"); if (ro) ro.onclick = () => api.updateGame(GID(code), { status: "play", endTriggered: g.endTriggered || Date.now(), endDismissed: true });
    notify();
  };
  // firma de lo que depende del reloj (ventanas de reglas, gracia, invitaciones): si cambia, se vuelve a pintar
  const visSig = () => !g || !me ? "" : JSON.stringify([activeRules(g).map(r => { const v = ruleVis(g, me, r, isGM && tab === "gm"); return [r.rid, v.show, v.canConsult, v.why]; }),
    activeMasters(g).map(x => [x.xid, masterVisible(g, me, x, isGM && tab === "gm")]), (g.events || []).filter(e => e.until && e.until > Date.now()).length,
    (me.memGrant || {}).all > Date.now(), (me.masterIntel || 0) > Date.now()]);
  const PENDING_T = ["claim", "acc", "report", "rulemaker", "freeskip", "ruleview"];
  const pendingCount = () => players.reduce((n, p) => n + pendingReqs(p).filter(r => PENDING_T.includes(r.t)).length, 0) + (g.masterProps || []).length + ((g.endTriggered && g.status === "play" && !g.endDismissed) ? 1 : 0);
  const known = c => !!mById(g, c.mid); // ignora cooperativas de versiones anteriores cuya misión ya no existe
  const myCoop = () => (g.coops || []).find(c => c.state === "active" && c.members.includes(me.id) && known(c));
  const myInvite = () => (g.coops || []).find(c => c.state === "invite" && c.members.includes(me.id) && known(c));
  const pendingReq = (t, k) => pendingReqs(me).find(r => r.t === t && (k == null || r.k === k));
  const dis = () => canAct(g) ? "" : "disabled";
  function eventsBanner() {
    if (!modOn(g, "events")) return "";
    const act = (g.events || []).filter(e => e.until && e.until > Date.now());
    return act.length ? `<div class="events">${act.map(e => `<span>⚡ <b>${esc(EVENTS[e.type].name)}</b> · ${esc(EVENTS[e.type].desc)} ${T(e.until, g)}</span>`).join("")}</div>` : "";
  }

  // ======================= JUGADOR =======================
  const progOf = (k, members) => (members || [me.id]).reduce((n, id) => n + (((P(id) || {}).prog || {})[k] || {}).n || 0, 0);
  function trkHTML(m, k, members) {
    const t = m.trk || {}; let h = "";
    if ((t.mode === "contador" || t.mode === "mixto") && t.target) { const n = progOf(k, members);
      h += `<div class="trk"><span>Progreso: <b>${n} / ${t.target}</b> ${esc(t.unit || "")}${t.uniq ? " (distintas)" : ""}${members && members.length > 1 ? " · compartido" : ""}</span>
        <span class="row"><button type="button" class="small" data-prog="${esc(k)}|-1" ${dis()}>−</button><button type="button" class="small" data-prog="${esc(k)}|1" ${dis()}>+1</button></span></div>${n >= t.target ? `<p class="pwon">¡Llegaste a la meta! Ya puedes reportarla.</p>` : ""}`; }
    if (t.dur) { const st = ((me.prog || {})[k] || {}).t0;
      h += `<div class="trk"><span>Duración requerida: <b>${t.dur >= 60 ? Math.round(t.dur / 60) + " min" : t.dur + " s"}</b>${st && st + t.dur * 1000 > Date.now() ? ` · ${T(st + t.dur * 1000, g)}` : st ? " · ✅ cumplida" : ""}</span><button type="button" class="small" data-tstart="${esc(k)}" ${dis()}>${st ? "Reiniciar" : "Iniciar cronómetro"}</button></div>`; }
    return h;
  }
  function playerHTML() {
    if (g.status === "lobby") return `<div class="panel"><h2>Agente ${esc(me.name)}</h2><div class="wait"><div class="pulse"></div><p>Esperando a que el Game Master inicie la operación…</p></div>
      <p class="muted small">Dentro: ${players.map(p => esc(p.name)).join(", ")}</p></div>
      <details class="panel" data-k="howto" open><summary>📖 Cómo se juega (léelo mientras empieza)</summary>${howtoHTML(g)}</details>`;
    if (me.out) return `<div class="panel"><h2>Fuera de la operación</h2></div>`;
    const sec = modOn(g, "secret");
    return `<div class="stats"><div><b>${totalPts(me)}</b><span>puntos</span></div><div><b>${totalCr(me)}</b><span>créditos</span></div><div><b>${freeSwaps(me)}</b><span>cambios gratis</span></div><div><b>${modOn(g, "acc") ? accLeft(me) : "—"}</b><span>acusaciones</span></div></div>
      ${publicHTML()}
      ${sec ? inviteHTML() + indSection("mission", "Misión individual") + indSection("mission2", "Misión extra") + coopHTML() + specHTML() : ""}
      ${modOn(g, "acc") ? accHTML() : ""}
      ${modOn(g, "shop") ? `<details class="panel" data-k="shop"><summary>🛒 Black Market · ${totalCr(me)} créditos</summary>${shopHTML()}</details>` : ""}
      <details class="panel" data-k="inv"><summary>🎒 Inventario · ${(me.inv || []).filter(i => i.state !== "used" && !(me.gmUsed || []).includes(i.id)).length}</summary>${invHTML()}</details>
      <details class="panel" data-k="howto"><summary>📖 Cómo se juega</summary>${howtoHTML(g)}</details>
      <details class="panel" data-k="hist"><summary>Mi historial</summary>${histHTML(me)}${(me.tx || []).length ? `<h3>Movimientos de créditos</h3><ul class="hist">${me.tx.slice().reverse().map(t => `<li><span>${esc(t.what)}</span><span class="${t.cr > 0 ? "plus" : t.cr < 0 ? "minus" : ""}">${t.cr > 0 ? "+" : ""}${t.cr} cr</span></li>`).join("")}</ul>` : ""}</details>`;
  }
  // ----- sección pública: reglas, títulos, actividad -----
  function publicHTML() {
    const rules = modOn(g, "rules") ? activeRules(g) : [], titles = modOn(g, "master") ? activeMasters(g) : [], a = modOn(g, "act") && g.activity;
    const offers = titles.filter(x => x.offer && x.offer.to === me.id && !(me.masterResp || []).some(r => r.xid === x.xid && r.at >= x.offer.at));
    if (!rules.length && !titles.length && !a && !offers.length) return (modOn(g, "rules") || modOn(g, "master") || modOn(g, "act")) ? `<section class="panel"><h2>📢 Público</h2><p class="muted small">Sin reglas, títulos ni actividades activas.</p></section>` : "";
    const now = Date.now(), gmView = isGM && tab === "gm";
    const ruleLi = r => { const v = ruleVis(g, me, r, gmView, now), vm = (r.vis || {}).mode || "limited";
      let body;
      if (v.show) body = `<p class="rtext">${esc(r.text)}</p>${v.untilHide ? `<p class="small muted">${v.why === "grace" ? "Período de gracia: " : ""}Se oculta en ${T(now + v.untilHide * 1000, g)}</p>` : ""}`;
      else body = `<p class="small">🔒 Oculta · ${esc(VIS_TXT[vm] || vm)}</p>${v.canConsult ? `<button type="button" class="small" data-consult="${esc(r.rid)}" ${dis()}>👁️ Consultar (${(r.vis || {}).window || 15} s)</button>` : v.why === "request" ? (pendingReqs(me).some(q => q.t === "ruleview" && q.rule === r.rid) ? `<p class="pending small">⏳ Solicitud enviada al Game Master</p>` : `<button type="button" class="small" data-askrule="${esc(r.rid)}" ${dis()}>Pedir consulta al Game Master</button>`) : v.nextIn ? `<p class="small muted">Podrás consultarla en ${T(now + v.nextIn * 1000, g)}</p>` : v.why === "initial" ? `<p class="small muted">Solo se mostró al inicio. ¡Ojalá la recuerdes!</p>` : ""}`;
      return `<li class="rule"><div class="phead"><b>📜 Regla #${r.num}${inGrace(r, now) ? ` <span class="pill">gracia</span>` : ""}</b>${T(r.until, g)}</div>${body}
        <div class="row small muted">Sanción: −${r.penalty}${r.origin === "compra" ? " · comprada" : ""}${modLive(g, "rules") ? ` <button type="button" class="ghost small" data-report="rule|${esc(r.rid)}" ${dis()}>🚨 Reportar</button>` : ""}</div></li>`; };
    const titleLi = x => { const vis = masterVisible(g, me, x, gmView, now);
      return `<li class="rule"><div class="phead"><b>👑 ${esc(x.name)} · ${x.holder === me.id ? "¡Tú!" : esc(nameOf(x.holder))}</b>${T(x.until, g)}</div>
        ${vis ? `<p class="small">${esc(x.instr)}</p>${x.params ? `<p class="small"><b>Parámetros:</b> ${esc(x.params)}</p>` : ""}` : `<p class="small muted">🔒 Instrucciones ocultas</p>`}
        ${modLive(g, "master") ? `<div class="row"><button type="button" class="ghost small" data-report="master|${esc(x.xid)}" ${dis()}>🚨 Reportar</button></div>` : ""}</li>`; };
    return `<section class="panel pub"><h2>📢 Público</h2>
      ${a ? `<div class="actbox"><b>🎲 Actividad: ${esc(a.name)}</b><p class="small">${esc(a.instr)}</p><p class="small muted">Participan: ${a.parts.map(id => esc(nameOf(id))).join(", ")} · Ganar +${a.reward} · Perder −${a.penalty}</p></div>` : ""}
      ${offers.map(x => `<div class="actbox"><b>${esc(nameOf(x.holder))} te ofrece su título «${esc(x.name)}»</b><div class="row"><button type="button" class="primary small" data-offer="${esc(x.xid)}|1">Aceptar</button><button type="button" class="small" data-offer="${esc(x.xid)}|0">Rechazar</button></div></div>`).join("")}
      ${rules.length ? `<ul class="rules">${rules.map(ruleLi).join("")}</ul>` : ""}
      ${titles.length ? `<ul class="rules">${titles.map(titleLi).join("")}</ul>` : ""}
      ${(me.memGrant || {}).all > now ? `<p class="pwon">🧠 Memoria activa: ves todas las reglas ${T(me.memGrant.all, g)}</p>` : ""}${(me.masterIntel || 0) > now ? `<p class="pwon">🕵️ Master Intel activo ${T(me.masterIntel, g)}</p>` : ""}</section>`;
  }
  function inviteHTML() {
    const c = myInvite(); if (!c) return "";
    const m = mById(g, c.mid), choose = m.roleSel === "eleccion_unica_o_gm", mine = (c.roleOf || {})[me.id], acc = (c.accepted || {})[me.id];
    const taken = r => Object.entries(c.roleOf || {}).some(([pid, ro]) => ro === r && pid !== me.id);
    return `<section class="panel coop"><div class="phead"><h2>🤝 Invitación privada</h2>${T(c.inviteUntil, g)}</div>
      <p>Te invitan a una misión cooperativa con <b>${c.members.filter(id => id !== me.id).map(id => esc(nameOf(id))).join(" y ")}</b>. Es voluntaria: rechazar no cuesta nada.${c.contract ? " (La pidió un Contrato secreto.)" : ""}</p>
      <div class="mcard coop"><div class="mhead"><span class="stamp">Cooperativa</span><span class="pts">${m.pts} pts · ${missionCr(m)} cr · ${m.mins || 15} min</span></div><h3>${esc(m.name)}</h3><p class="obj">${esc(m.common || m.obj)}</p>
        ${choose ? `<p class="role"><b>Elige tu papel (cada papel solo una persona):</b></p>${(m.roles || []).map((r, i) => `<label class="check menuopt"><input type="radio" name="role-${c.cid}" id="role-${c.cid}-${i}" data-keep value="${i}" ${mine === i ? "checked" : ""} ${taken(i) ? "disabled" : ""}><span><b>${"ABC"[i]}:</b> ${esc(r)}${taken(i) ? " <i>(ya lo eligió alguien)</i>" : mine === i ? " <i>(tuyo)</i>" : ""}</span></label>`).join("")}` : mine != null ? `<p class="role"><b>Tu parte:</b> ${esc((m.roles || [])[mine] || "")}</p>` : ""}</div>
      <p class="small muted">Aceptaron: ${c.members.filter(id => (c.accepted || {})[id]).map(id => esc(nameOf(id))).join(", ") || "nadie todavía"}. El reloj empieza cuando todos acepten.</p>
      <div class="row"><button type="button" class="primary" data-inv="${esc(c.cid)}|1" ${dis()}>${acc ? (choose && mine == null ? "Confirmar papel" : "✅ Aceptada") : "Aceptar"}</button><button type="button" class="ghost" data-inv="${esc(c.cid)}|0" ${dis()}>Rechazar</button></div></section>`;
  }
  function indSection(slot, title) {
    const mm = me[slot], m = mm && mById(g, mm.mid), k = slot === "mission" ? "ind" : "ind2";
    if (!m) return slot === "mission" ? `<section class="panel"><h2>${title}</h2>${me.menuOpts ? menuHTML() : `<p class="muted">${g.paused || !g.autoAssign || !modLive(g, "secret") ? "Sin misión por ahora: la asignación está en pausa." : "Recibiendo tu siguiente misión…"}</p>`}</section>` : "";
    const dob = slot === "mission" && invItem(me, "doble", "active"), imm = invItem(me, "inmunidad", "active"), pc = pendingReq("claim", k), fs = pendingReq("freeskip", k);
    return `<section class="panel"><div class="phead"><h2>${title}</h2>${mm.endsAt ? T(mm.endsAt, g) : ""}</div>${missionCard(g, m, "", { slot: k, bonusLost: (g.bonusLost || []).includes(inst(mm)), param: mm.param })}
      ${trkHTML(m, inst(mm))}
      ${dob && dob.inst === inst(mm) ? `<p class="pwon">🎲 Doble o nada activo en esta misión.</p>` : ""}${imm && imm.inst === inst(mm) ? `<p class="pwon">🛡️ Inmunidad activa en esta misión.</p>` : ""}
      ${pc ? `<p class="pending">⏳ Esperando al Game Master…</p>` : ""}${fs ? `<p class="pending">⏳ Pediste cambiarla sin penalización…</p>` : ""}
      <div class="row"><button type="button" class="primary" data-act="claim-${k}" ${pc ? "disabled" : dis()}>✅ La completé</button>
      <button type="button" class="ghost" data-act="swap-${k}" ${dis()}>${m.freeSkip ? "🔄 Cambiar gratis" : k === "ind" ? "🔄 Cambiar misión" : "Abandonar"}</button>
      ${!m.freeSkip && !fs ? `<button type="button" class="ghost" data-act="cant-${k}" ${dis()}>No puedo hacerla</button>` : ""}</div></section>`;
  }
  function coopHTML() {
    const c = myCoop(); if (!c) return "";
    const cm = mById(g, c.mid), ro = (c.roleOf || c.roles || {})[me.id];
    const msgs = c.members.flatMap(id => ((P(id) || {}).chat || []).filter(x => x.cid === c.cid).map(x => ({ ...x, who: id }))).sort((a, b) => a.at - b.at).slice(-30);
    return `<section class="panel coop"><div class="phead"><h2>Misión cooperativa</h2>${T(c.endsAt, g)}</div>
      ${missionCard(g, cm, `<p class="partners">Con: <b>${c.members.filter(id => id !== me.id).map(id => esc(nameOf(id))).join(" y ")}</b></p>${ro != null && cm.roles ? `<p class="role"><b>Tu parte (${"ABC"[ro]}):</b> ${esc(cm.roles[ro])}</p>` : ""}`, { bonusLost: (g.bonusLost || []).includes(c.cid), role: ro })}
      ${trkHTML(cm, c.cid, c.members)}
      <details data-k="chat-${c.cid}" open><summary class="small">💬 Chat privado del equipo (${msgs.length})</summary>
        <ul class="chat">${msgs.map(x => `<li class="${x.who === me.id ? "mine" : ""}"><b>${esc(nameOf(x.who))}:</b> ${esc(x.txt)}</li>`).join("") || `<li class="muted small">Nadie ha escrito.</li>`}</ul>
        <div class="row"><input id="chat-${c.cid}" data-keep maxlength="140" placeholder="Mensaje solo para tu equipo" style="flex:1"><button type="button" class="small" data-chat="${esc(c.cid)}">Enviar</button></div></details>
      ${pendingReq("claim", "coop") ? `<p class="pending">⏳ Esperando al Game Master…</p>` : ""}
      <div class="row"><button type="button" class="primary" data-act="claim-coop" ${pendingReq("claim", "coop") ? "disabled" : dis()}>✅ La completamos</button>
        <button type="button" class="ghost" data-act="abandon-coop" ${dis()}>Abandonar (−${PEN_ABANDON})</button></div></section>`;
  }
  function specHTML() {
    const s = me.special && mById(g, me.special.mid); if (!s) return "";
    return `<section class="panel spec"><div class="phead"><h2>Misión especial</h2>${T(me.special.endsAt, g)}</div>
      ${missionCard(g, s, "", { bonusLost: (g.bonusLost || []).includes(inst(me.special)), param: me.special.param })}${trkHTML(s, inst(me.special))}
      ${pendingReq("claim", "spec") ? `<p class="pending">⏳ Esperando al Game Master…</p>` : ""}<div class="row"><button type="button" class="primary" data-act="claim-spec" ${pendingReq("claim", "spec") ? "disabled" : dis()}>✅ La completé</button></div></section>`;
  }
  function accHTML() {
    const accs = (me.reqs || []).filter(r => r.t === "acc");
    return `<section class="panel"><div class="phead"><h2>🔎 Presentar acusación</h2><span class="muted small">${accLeft(me)} disponibles</span></div>
      ${evNow(g, "tregua") ? `<p class="pending">🕊️ Tregua: ahora no se pueden presentar acusaciones.</p>` : `
      <p class="muted small">Hay que adivinar el <b>objetivo</b>. Acierto: +100 (o +50 si su misión es protegida o de bonificación). Fallo: sin penalización, pero gastas un intento. No puedes acusar una cooperativa en la que participas ni invitaciones.</p>
      <label>Sospechoso<select id="accT" data-keep><option value="">Elige…</option>${players.filter(p => p.id !== me.id && !p.out).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
      <label>¿Cuál crees que es su misión?<textarea id="accX" data-keep rows="2" maxlength="200" placeholder="Ej. Quiere conseguir que alguien diga «pingüino»"></textarea></label>
      <label>¿Qué comportamiento te hizo sospechar?<textarea id="accW" data-keep rows="2" maxlength="200" placeholder="Ej. Lleva rato hablando de animales del polo sur"></textarea></label>
      <button type="button" data-act="accuse" ${accLeft(me) > 0 ? dis() : "disabled"}>Enviar acusación</button>`}
      ${accs.length ? `<ul class="hist">${accs.slice().reverse().map(r => { const v = (me.res || {})[r.id]; return `<li><span>Contra ${esc(nameOf(r.target))}: «${esc(r.text)}»</span><span class="${v ? (v.ok ? "plus" : "") : "pend"}">${v ? (v.ok ? "Correcta" : v.status === "void" || v.status === "late" ? "No aplicó" : "No acertada") : "⏳ En revisión"}</span></li>`; }).join("")}</ul>` : ""}</section>`;
  }
  function menuHTML() {
    return `<p><b>🍽️ Menú secreto:</b> elige tu siguiente misión.</p>${me.menuOpts.map(id => { const m = mById(g, id); return `<label class="check menuopt"><input type="radio" name="menu" value="${esc(id)}"><span><b>${esc(m.name)}</b> (${m.pts} pts · ${TYPE_TXT[ptype(g, id)]})<br><span class="small">${esc(m.obj)}</span></span></label>`; }).join("")}<button type="button" class="primary" data-act="menu-pick" ${dis()}>Elegir esta misión</button>`;
  }
  const boughtN = id => (me.tx || []).filter(t => t.pw === id && t.type === "buy").length;
  const boxN = () => (me.tx || []).filter(t => t.type === "box").length;
  function shopHTML() {
    if (!modLive(g, "shop")) return `<p class="muted small">El Black Market está en pausa.</p>`;
    const bf = evNow(g, "bf"), groups = [["shop", "Poderes"], ["master", "👑 Master Cards"], ["rules", "📜 Moose Rules"]];
    return `${bf ? `<p class="pwon">🏷️ Black Friday: 50% de descuento.</p>` : ""}<p class="muted small">Los créditos solo sirven aquí; no cuentan para la clasificación.</p>
      ${groups.map(([gk, gt]) => { const list = POWERS.filter(pw => pw.mod === gk && shopAvail(g, pw)); if (!list.length) return "";
        return `<h3>${gt}</h3><ul class="shop">${list.map(pw => { const c = powerCfg(g, pw.id), price = priceNow(g, pw.id), limited = c.limit && boughtN(pw.id) >= c.limit;
          return `<li><div><b>${esc(pw.name)}</b> <span class="price">${price} cr${bf ? ` <s>${c.price}</s>` : ""}</span>${c.limit ? ` <span class="small muted">(máx. ${c.limit})</span>` : ""}<p class="small muted">${esc(pw.desc)}</p></div><button type="button" data-buy="${pw.id}" ${limited || totalCr(me) < price ? "disabled" : dis()}>${limited ? "Ya lo compraste" : "Comprar"}</button></li>`; }).join("")}</ul>`; }).join("")}
      <ul class="shop"><li><div><b>🎁 Caja misteriosa</b> <span class="price">${BOX_PRICE(g)} cr</span> <span class="small muted">(${boxN()}/${BOX_MAX(g)})</span><p class="small muted">Premio al azar: Inmunidad, 50 créditos, misión especial, 100 puntos, Segunda oportunidad… o nada.</p></div><button type="button" data-buy="box" ${totalCr(me) < BOX_PRICE(g) || boxN() >= BOX_MAX(g) ? "disabled" : dis()}>${boxN() >= BOX_MAX(g) ? "Límite alcanzado" : "Abrir"}</button></li></ul>`;
  }
  function invHTML() {
    const items = (me.inv || []).filter(i => i.state !== "used" && !(me.gmUsed || []).includes(i.id));
    if (!items.length) return `<p class="muted small">No tienes poderes. Cómpralos en el Black Market.</p>`;
    return `<ul class="shop">${items.map(i => { const pw = POWERS.find(x => x.id === i.pw);
      const st = i.state === "active" ? `<span class="pwon">Activo</span>` : ""; let btn = "";
      if (i.state !== "active") {
        if (["inmunidad", "doble"].includes(i.pw)) btn = me.mission ? `<button type="button" data-use="${i.id}" ${dis()}>Activar en mi misión actual</button>` : `<span class="small muted">Necesitas una misión individual activa.</span>`;
        if (i.pw === "segunda") btn = `<span class="small muted">Se ofrece al cambiar de misión.</span>`;
        if (i.pw === "seguro") btn = `<span class="small muted">Se aplica solo en tu próximo abandono con penalización.</span>`;
        if (i.pw === "shield") btn = `<span class="small muted">Se aplica sola en tu próxima sanción pública aprobada.</span>`;
        if (["menu", "extra"].includes(i.pw)) btn = `<button type="button" data-use="${i.id}" ${dis()}>Usar</button>`;
        if (i.pw === "rayosx") btn = `<div class="row"><select id="rx-${i.id}">${players.filter(p => p.id !== me.id && p.mission).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><button type="button" data-use="${i.id}" ${dis()}>Ver categoría</button></div>`;
        if (i.pw === "tiempo") btn = (myCoop() || me.special || (me.mission && me.mission.endsAt)) ? `<button type="button" data-use="${i.id}" ${dis()}>+5 minutos</button>` : `<span class="small muted">Necesitas una misión con temporizador activa.</span>`;
      }
      return `<li><div><b>${esc(pw ? pw.name : i.pw)}</b> ${st}<p class="small muted">${esc(pw ? pw.desc : "")}</p></div>${btn}</li>`; }).join("")}</ul>`;
  }
  function histHTML(p) {
    const h = (p.hist || []).slice().reverse();
    if (!h.length) return `<p class="muted small">Todavía nada.</p>`;
    return `<ul class="hist">${h.map(e => { const m = e.mid && mById(g, e.mid); return `<li><span>${esc(KIND_TXT[e.kind] || "")}${m ? ` · ${esc(m.name)}` : e.target ? ` · contra ${esc(nameOf(e.target))}` : ""}${e.note ? ` · ${esc(e.note)}` : ""}</span><span class="${e.pts > 0 ? "plus" : e.pts < 0 ? "minus" : ""}">${esc(RES_TXT[e.res] || e.res)}${e.pts ? ` ${e.pts > 0 ? "+" : ""}${e.pts}` : ""}${e.cr ? ` · ${e.cr > 0 ? "+" : ""}${e.cr} cr` : ""}</span></li>`; }).join("")}</ul>`;
  }
  const crSelf = () => me.crSelf == null ? START_CREDITS : me.crSelf;
  const upMe = patch => api.updatePlayer(GID(code), me.id, patch);
  const req = (patch, extra = {}) => upMe({ ...extra, reqs: [...(me.reqs || []), { id: rid(8), at: Date.now(), ...patch }] });
  function abandonInd(k) {
    const slot = k === "ind" ? "mission" : "mission2", mm = me[slot], m = mById(g, mm.mid);
    const seg = invItem(me, "segunda"), ins = invItem(me, "seguro"), dob = k === "ind" && invItem(me, "doble", "active"), dobOn = dob && dob.inst === inst(mm);
    const freeCat = !!m.freeSkip && !dobOn, free = !freeCat && k === "ind" && freeSwaps(me) > 0;
    const doIt = useSeg => {
      const patch = { [slot]: null }; let pts = 0, res = "cambiada", inv = me.inv || [], noteTxt = "";
      if (freeCat) noteTxt = "cambio gratis (categoría 4)";
      else if (useSeg) { inv = inv.map(i => i.id === seg.id ? { ...i, state: "used" } : i); noteTxt = "Segunda oportunidad"; }
      else if (dobOn) { pts = -100; res = "abandonada"; inv = inv.map(i => i.id === dob.id ? { ...i, state: "used" } : i); noteTxt = "Doble o nada perdido"; }
      else if (free) patch.swapsUsed = (me.swapsUsed || 0) + 1;
      else if (ins) { inv = inv.map(i => i.id === ins.id ? { ...i, state: "used" } : i); res = "abandonada"; noteTxt = "Seguro de misión"; }
      else { pts = -PEN_ABANDON; res = "abandonada"; }
      patch.inv = inv; if (pts) patch.ptsSelf = (me.ptsSelf || 0) + pts;
      patch.hist = hpush(me, { mid: m.id, kind: k, res, pts, note: noteTxt });
      upMe(patch);
    };
    if (freeCat) return modal("¿Cambiar de misión?", "Esta misión es de cambio gratis: no gastas cambios ni pierdes puntos.", [{ label: "Cancelar" }, { label: "Cambiar", primary: true, fn: () => doIt(false) }]);
    const cost = dobOn ? "pierdes 100 puntos (Doble o nada)" : free ? `usas uno de tus ${freeSwaps(me)} cambios gratis` : ins ? "tu Seguro de misión evita la penalización" : `pierdes ${PEN_ABANDON} puntos`;
    const btns = [{ label: "Cancelar" }];
    if (seg && !dobOn) btns.push({ label: "Usar Segunda oportunidad", fn: () => doIt(true) });
    btns.push({ label: k === "ind" ? "Cambiar" : "Abandonar", primary: true, fn: () => doIt(false) });
    modal(k === "ind" ? "¿Cambiar de misión?" : "¿Abandonar la misión extra?", `Si continúas, ${cost}.${seg && !dobOn ? " También puedes usar tu Segunda oportunidad (sin costo)." : ""}<br><span class="small muted">Si te falta material o te incomoda, mejor usa «No puedo hacerla»: el Game Master puede cambiarla sin penalización.</span>`, btns);
  }
  // ----- compras -----
  const playerOpts = (filter = () => true) => players.filter(p => p.id !== me.id && !p.out && filter(p)).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
  const ruleOpts = (filter = () => true) => activeRules(g).filter(filter).map(r => `<option value="${esc(r.rid)}">Regla #${r.num}${ruleVis(g, me, r, false).show ? ` · ${esc(r.text.slice(0, 40))}` : ""}</option>`).join("");
  function buy(id) {
    if (!canAct(g)) return toast("La partida está en pausa");
    if (id === "box") { if (boxN() >= BOX_MAX(g)) return toast("Ya abriste el máximo de cajas"); return modal("🎁 ¿Abrir una caja misteriosa?", `Cuesta ${BOX_PRICE(g)} créditos. El premio sale al azar.`, [{ label: "Cancelar" }, { label: "Abrir", primary: true, fn: openBox }]); }
    const pw = powerCfg(g, id), price = priceNow(g, id);
    if (!shopAvail(g, pw)) return toast("Ese artículo no está disponible ahora");
    if (totalCr(me) < price) return toast("No te alcanzan los créditos");
    if (pw.limit && boughtN(id) >= pw.limit) return toast("Ya alcanzaste el límite de ese artículo");
    const myTitle = activeMasters(g).find(x => x.holder === me.id);
    let extraUI = "", check = () => "";
    if (id === "contrato") extraUI = `<label>¿Con quién?<select data-mv="partner">${playerOpts(p => !activeCoop(g, p.id))}</select></label>`;
    if (["mext", "mtransfer"].includes(id) && !myTitle) return toast("Necesitas tener un título activo");
    if (id === "mtransfer") extraUI = `<label>¿A quién?<select data-mv="to">${playerOpts(p => !activeMasters(g).some(x => x.holder === p.id))}</select></label>`;
    if (["randmaster", "choosemaster"].includes(id) && activeMasters(g).length >= cfg(g, "master.max")) return toast("No hay plazas de títulos ahora");
    if (id === "choosemaster") { const opts = shuffle(MASTERS.concat(g.customMasters || []).filter(c => !(g.masterOff || []).includes(c.id) && (!c.needsRules || modOn(g, "rules")) && !activeMasters(g).some(x => x.card === c.id))).slice(0, 3);
      if (!opts.length) return toast("No hay títulos disponibles");
      extraUI = opts.map((c, i) => `<label class="check menuopt"><input type="radio" name="mch" data-pick value="${esc(c.id)}" ${i ? "" : "checked"}><span><b>${esc(c.name)}</b><br><span class="small">${esc(c.instr)}</span></span></label>`).join("") + `<label>Parámetros (opcional: palabra, gesto, número…)<input data-mv="params" maxlength="60"></label>`; }
    if (id === "selector") { const act = new Set(activeRules(g).map(r => r.bankId)); const bank = RULE_BANK.concat(g.customRules || []).filter(r => !act.has(r.id) && !(g.ruleOff || []).includes(r.id));
      if (!bank.length) return toast("No quedan reglas en el banco");
      extraUI = `<label>Regla<select data-mv="bankId">${bank.map(r => `<option value="${esc(r.id)}">${esc(r.text)}</option>`).join("")}</select></label>`; }
    if (["breaker", "swap", "reminder", "refresh"].includes(id)) { if (!activeRules(g).length) return toast("No hay reglas activas"); extraUI = `<label>¿Qué regla?<select data-mv="rule">${ruleOpts()}</select></label>`; }
    if (["classified", "photo"].includes(id) && !activeRules(g).length) return toast("No hay reglas activas");
    if (id === "rulemaker") extraUI = `<label>Tu regla (todos la obedecen, tú también)<textarea data-mv="text" rows="2" maxlength="140" placeholder="Ej. Nadie puede decir «sí»"></textarea></label>
      <div class="row"><label class="small">Duración<select data-mv="mins">${[5, 10, 15, 20].map(n => opt(n, n + " min", 10)).join("")}</select></label><label class="small">Sanción<select data-mv="penalty">${[0, 25, 50].map(n => opt(n, "−" + n, 25)).join("")}</select></label></div>`;
    modal(`¿Comprar ${esc(pw.name)}?`, `<p>${esc(pw.desc)}</p><p><b>${price} créditos</b>${id === "contrato" ? " (se cobran cuando se envíe la invitación; si no acepta, se devuelven)" : ""}.</p>${extraUI}`, [{ label: "Cancelar" }, { label: "Comprar", primary: true, fn: (pick, v) => {
      const txId = rid(8), now = Date.now(), tx = (what, cr) => [...(me.tx || []), { id: txId, at: now, type: "buy", pw: id, what, cr }];
      const pay = { crSelf: crSelf() - price, tx: tx(`Compra: ${pw.name}`, -price) };
      if (id === "contrato") { if (!v.partner) { toast("Elige con quién"); return false; } return void req({ t: "power", pw: "contrato", partner: v.partner, cost: price }, { tx: tx("Contrato secreto (se cobra al enviarse)", 0) }).then(() => toast("Contrato solicitado")); }
      if (id === "rulemaker") { const text = (v.text || "").trim(); if (text.length < 4) { toast("Escribe tu regla"); return false; } return void req({ t: "rulemaker", text, mins: +v.mins, penalty: +v.penalty, cost: price }, pay).then(() => toast("Regla enviada al Game Master")); }
      if (id === "mintel") return void upMe({ ...pay, masterIntel: now + 30000 }).then(() => toast("Ves los títulos 30 segundos"));
      if (id === "classified") return void upMe({ ...pay, memGrant: { ...(me.memGrant || {}), all: now + 30000 } }).then(() => toast("Ves todas las reglas 30 segundos"));
      if (id === "photo") return void upMe({ ...pay, memGrant: { ...(me.memGrant || {}), all: now + 300000 } }).then(() => toast("Ves todas las reglas 5 minutos"));
      if (id === "refresh") { const r = activeRules(g).find(x => x.rid === v.rule); if (!r) return; return void upMe({ ...pay, memGrant: { ...(me.memGrant || {}), [r.rid]: now + ((r.vis || {}).window || 15) * 1000 } }).then(() => toast(`Ves la Regla #${r.num}`)); }
      if (["interferencia", "comodin", "randmaster", "mext", "roulette"].includes(id)) return void req({ t: "power", pw: id, cost: price }, pay).then(() => toast("Enviado"));
      if (id === "choosemaster") return void req({ t: "power", pw: id, cost: price, card: pick, params: (v.params || "").trim() }, pay).then(() => toast("Enviado"));
      if (id === "mtransfer") { if (!v.to) { toast("Elige a quién"); return false; } return void req({ t: "power", pw: id, cost: price, to: v.to }, pay).then(() => toast("Oferta enviada")); }
      if (id === "selector") return void req({ t: "power", pw: id, cost: price, bankId: v.bankId }, pay).then(() => toast("Enviado"));
      if (["breaker", "swap", "reminder"].includes(id)) return void req({ t: "power", pw: id, cost: price, rule: v.rule }, pay).then(() => toast("Enviado"));
      upMe({ ...pay, inv: [...(me.inv || []), { id: rid(8), pw: id, state: "owned", at: now }] }).then(() => toast(`Compraste ${pw.name}`));
    } }]);
  }
  function openBox() {
    const price = BOX_PRICE(g); if (totalCr(me) < price) return toast("No te alcanzan los créditos"); if (boxN() >= BOX_MAX(g)) return toast("Límite de cajas");
    let prize = weightedPick(BOX_PRIZES, b => boxW(g, b));
    const immBought = (me.tx || []).some(t => t.pw === "inmunidad" && (t.type === "buy" || t.type === "box"));
    if (prize.id === "inmunidad" && immBought) prize = BOX_PRIZES[5];
    const tx = [...(me.tx || []), { id: rid(8), at: Date.now(), type: "box", pw: prize.id === "inmunidad" ? "inmunidad" : null, what: `Caja misteriosa: ${prize.txt}`, cr: -price }];
    const patch = { crSelf: crSelf() - price + (prize.id === "cr50" ? 50 : 0), tx, hist: hpush(me, { kind: "shop", res: "caja", pts: prize.id === "pts100" ? 100 : 0, note: prize.txt }) };
    if (prize.id === "pts100") patch.ptsSelf = (me.ptsSelf || 0) + 100;
    if (prize.id === "inmunidad" || prize.id === "segunda") patch.inv = [...(me.inv || []), { id: rid(8), pw: prize.id, state: "owned", at: Date.now() }];
    const after = () => modal("🎁 Caja misteriosa", `<p class="big">${esc(prize.txt)}</p>`, [{ label: "OK", primary: true }]);
    if (prize.id === "especial") req({ t: "power", pw: "boxspec", cost: 0 }, patch).then(after); else upMe(patch).then(after);
  }
  function usePower(itemId) {
    if (!canAct(g)) return toast("La partida está en pausa");
    const it = (me.inv || []).find(i => i.id === itemId); if (!it) return;
    const setInv = fn => (me.inv || []).map(i => i.id === itemId ? fn(i) : i);
    if (it.pw === "inmunidad" || it.pw === "doble") { const m = mById(g, me.mission.mid);
      if (it.pw === "inmunidad" && ptype(g, m.id) !== "inf") return modal("Inmunidad", `Tu misión actual es ${TYPE_TXT[ptype(g, m.id)]}: no la necesita. Guárdala para una misión de infiltración.`, [{ label: "OK", primary: true }]);
      if (pendingReq("claim", "ind")) return toast("Ya reportaste esta misión");
      return upMe({ inv: setInv(i => ({ ...i, state: "active", inst: inst(me.mission), at: Date.now() })) }).then(() => toast("Poder activado")); }
    if (it.pw === "menu") return upMe({ inv: setInv(i => ({ ...i, state: "active", at: Date.now() })) }).then(() => toast("Tu siguiente misión la eliges tú"));
    if (it.pw === "extra") return upMe({ inv: setInv(i => ({ ...i, state: "active", at: Date.now() })) }).then(() => toast("Recibirás una misión extra"));
    if (it.pw === "rayosx") { const t = P($("#rx-" + itemId).value); if (!t || !t.mission) return;
      const m = mById(g, t.mission.mid); return upMe({ inv: setInv(i => ({ ...i, state: "used", usedAt: Date.now(), on: t.id })) }).then(() => modal("🩻 Visión de rayos X", `La misión individual de <b>${esc(t.name)}</b> es de la categoría:<p class="big">${esc(m.cat)}</p>`, [{ label: "OK", primary: true }])); }
    if (it.pw === "tiempo") {
      if (me.special && me.special.endsAt > Date.now()) return upMe({ special: { ...me.special, endsAt: me.special.endsAt + 5 * 60000 }, inv: setInv(i => ({ ...i, state: "used" })) }).then(() => toast("+5 minutos"));
      if (me.mission && me.mission.endsAt > Date.now()) return upMe({ mission: { ...me.mission, endsAt: me.mission.endsAt + 5 * 60000 }, inv: setInv(i => ({ ...i, state: "used" })) }).then(() => toast("+5 minutos"));
      const c = myCoop(); if (c) return req({ t: "power", pw: "tiempocoop", cid: c.cid, cost: 0 }, { inv: setInv(i => ({ ...i, state: "used" })) }).then(() => toast("+5 minutos (en camino)"));
    }
  }
  function report(kind, ref) {
    if (!canAct(g)) return toast("No se puede reportar durante la pausa");
    const last = Math.max(0, ...(me.reqs || []).filter(r => r.t === "report").map(r => r.at)), cd = cfg(g, "report.cooldown") * 1000;
    if (Date.now() - last < cd) return toast(`Espera ${Math.ceil((last + cd - Date.now()) / 1000)} s para otro reporte`);
    const x = kind === "rule" ? activeRules(g).find(r => r.rid === ref) : activeMasters(g).find(m => m.xid === ref); if (!x) return;
    modal("🚨 Reportar infracción", `<p>${kind === "rule" ? `Regla #${x.num}` : `Título ${esc(x.name)}`}. El Game Master decide si aplica la sanción.</p>
      <label>¿Quién la incumplió?<select data-mv="target">${players.filter(p => !p.out).map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.id === me.id ? " (yo)" : ""}</option>`).join("")}</select></label>
      <label>¿Qué pasó? (opcional)<input data-mv="text" maxlength="120"></label>`, [{ label: "Cancelar" }, { label: "Reportar", primary: true, fn: (_, v) => void req({ t: "report", kind, ref, target: v.target, text: (v.text || "").trim() }).then(() => toast("Reporte enviado")) }]);
  }
  function bindPlayer() {
    $$("[data-act]").forEach(b => b.onclick = () => {
      if (!canAct(g)) return toast("La partida está en pausa");
      const a = b.dataset.act, c = myCoop();
      if (a === "claim-ind" || a === "claim-ind2") { const k = a.slice(6), mm = me[k === "ind" ? "mission" : "mission2"]; req({ t: "claim", k, mid: mm.mid, inst: inst(mm) }).then(() => toast("Enviado al Game Master")); }
      if (a === "swap-ind" || a === "swap-ind2") abandonInd(a.slice(5));
      if (a === "cant-ind" || a === "cant-ind2") { const k = a.slice(5), mm = me[k === "ind" ? "mission" : "mission2"];
        modal("¿No puedes hacerla?", `<p>El Game Master puede cambiarla sin penalización y sin gastar tus cambios.</p><label class="check menuopt"><input type="radio" name="why" data-pick value="Falta de material" checked><span>Me falta material o no se puede en este lugar</span></label><label class="check menuopt"><input type="radio" name="why" data-pick value="Me incomoda"><span>Me incomoda hacerla</span></label>`,
          [{ label: "Cancelar" }, { label: "Pedir cambio", primary: true, fn: why => void req({ t: "freeskip", k, mid: mm.mid, inst: inst(mm), reason: why }).then(() => toast("Enviado al Game Master")) }]); }
      if (a === "claim-coop") req({ t: "claim", k: "coop", cid: c.cid }).then(() => toast("Enviado al Game Master"));
      if (a === "abandon-coop") modal("¿Abandonar la cooperativa?", `Pierdes ${PEN_ABANDON} puntos (salvo que tengas Seguro de misión) y se cancela para todos.`, [{ label: "Cancelar" }, { label: "Sí, abandonar", primary: true, fn: () => void req({ t: "abandon", k: "coop", cid: c.cid }) }]);
      if (a === "claim-spec") req({ t: "claim", k: "spec", mid: me.special.mid, inst: inst(me.special) }).then(() => toast("Enviado al Game Master"));
      if (a === "menu-pick") { const pick = $$('input[name="menu"]').find(x => x.checked); if (!pick) return toast("Elige una opción");
        upMe({ mission: indInstance(mById(g, pick.value)), menuOpts: null, menuRelease: me.menuOpts.filter(x => x !== pick.value) }); }
      if (a === "accuse") { if (evNow(g, "tregua")) return toast("Tregua: no se puede acusar ahora");
        const t = $("#accT").value, x = ($("#accX").value || "").trim(), w = ($("#accW").value || "").trim();
        if (!t || x.length < 5 || w.length < 3) return toast("Elige a alguien y llena los dos campos");
        const TT = P(t), tc = (g.coops || []).find(cc => cc.state === "active" && cc.members.includes(t) && !cc.members.includes(me.id)), snap = [];
        if (TT.mission) snap.push({ slot: "ind", mid: TT.mission.mid, inst: inst(TT.mission) });
        if (TT.mission2) snap.push({ slot: "ind2", mid: TT.mission2.mid, inst: inst(TT.mission2) });
        if (tc) snap.push({ slot: "coop", mid: tc.mid, inst: tc.cid });
        if (TT.special) snap.push({ slot: "spec", mid: TT.special.mid, inst: inst(TT.special) });
        modal("¿Enviar acusación?", `Acusas a <b>${esc(TT.name)}</b>: «${esc(x)}».<br>Te quedarán ${accLeft(me) - 1} acusaciones.`, [{ label: "Cancelar" }, { label: "Enviar", primary: true, fn: async () => {
          await upMe({ accUsed: (me.accUsed || 0) + 1, reqs: [...(me.reqs || []), { id: rid(8), at: Date.now(), t: "acc", target: t, text: x, why: w, snap }] });
          clearDrafts("accT", "accX", "accW"); toast("Acusación enviada: en revisión"); } }]); }
    });
    $$("[data-buy]").forEach(b => b.onclick = () => buy(b.dataset.buy));
    $$("[data-use]").forEach(b => b.onclick = () => usePower(b.dataset.use));
    $$("[data-prog]").forEach(b => b.onclick = () => { const [k, d] = b.dataset.prog.split("|"), cur = (me.prog || {})[k] || { n: 0, log: [] };
      const n = Math.max(0, (cur.n || 0) + +d); if (n === cur.n) return; upMe({ prog: { ...(me.prog || {}), [k]: { ...cur, n, log: [...(cur.log || []), { d: +d, at: Date.now() }].slice(-40) } } }); });
    $$("[data-tstart]").forEach(b => b.onclick = () => { const k = b.dataset.tstart, cur = (me.prog || {})[k] || {}; upMe({ prog: { ...(me.prog || {}), [k]: { ...cur, t0: Date.now() } } }); });
    $$("[data-chat]").forEach(b => b.onclick = () => { const cid = b.dataset.chat, el = $("#chat-" + cid), txt = (el.value || "").trim(); if (!txt) return;
      upMe({ chat: [...(me.chat || []), { id: rid(6), cid, txt, at: Date.now() }].slice(-60) }).then(() => { clearDrafts("chat-" + cid); el.value = ""; }); });
    $$("[data-inv]").forEach(b => b.onclick = () => { const [cid, yes] = b.dataset.inv.split("|"), c = (g.coops || []).find(x => x.cid === cid); if (!c) return;
      if (yes === "0") return modal("¿Rechazar la invitación?", "No pierdes nada y tu misión individual sigue.", [{ label: "Cancelar" }, { label: "Rechazar", primary: true, fn: () => void upMe({ coopResp: [...(me.coopResp || []), { cid, accept: false, at: Date.now() }] }) }]);
      const m = mById(g, c.mid), pick = $$(`input[name="role-${cid}"]`).find(x => x.checked);
      if (m.roleSel === "eleccion_unica_o_gm" && !pick && (c.roleOf || {})[me.id] == null) return toast("Elige tu papel");
      upMe({ coopResp: [...(me.coopResp || []), { cid, accept: true, role: pick ? +pick.value : null, at: Date.now() }] }).then(() => toast("¡Aceptada!")); });
    $$("[data-consult]").forEach(b => b.onclick = () => upMe({ ruleViews: { ...(me.ruleViews || {}), [b.dataset.consult]: Date.now() } }));
    $$("[data-askrule]").forEach(b => b.onclick = () => req({ t: "ruleview", rule: b.dataset.askrule }).then(() => toast("Solicitud enviada")));
    $$("[data-report]").forEach(b => b.onclick = () => { const [k, ref] = b.dataset.report.split("|"); report(k, ref); });
    $$("[data-offer]").forEach(b => b.onclick = () => { const [xid, yes] = b.dataset.offer.split("|"); upMe({ masterResp: [...(me.masterResp || []), { xid, accept: yes === "1", at: Date.now() }] }); });
  }

  // ----- avisos discretos -----
  // En la pestaña Game Master los avisos personales no abren ventanas: solo aparece una barra para verlos en «Mi expediente».
  function notify() {
    if ($(".modal") || g.status !== "play") return;
    const quiet = isGM && tab === "gm", hit = notifyCore(quiet);
    if (!quiet) return;
    const old = $("#gmNote"); if (old) old.remove();
    const tb = $('[data-tab="me"]'); if (tb) tb.textContent = "Mi expediente" + (hit ? " · 📩" : "");
    if (!hit) return;
    const bar = document.createElement("button"); bar.type = "button"; bar.id = "gmNote"; bar.className = "notebar"; bar.textContent = "📩 Tienes un aviso nuevo en tu expediente · Ver";
    bar.onclick = () => { tab = "me"; ls.set("sm-tab", tab); render(); };
    const tabs = $(".tabs"); if (tabs) tabs.after(bar);
    if (!gmBuzzed.has(hit)) { gmBuzzed.add(hit); buzz(); }
  }
  const gmBuzzed = new Set();
  function notifyCore(quiet) {
    const sk = k => "sm-seen:" + code + ":" + me.id + ":" + k;
    const show = (key, val, title, body) => { if (ls.get(sk(key)) === val) return false; if (quiet) return key + ":" + val; ls.set(sk(key), val); buzz(); modal(title, body, [{ label: "Entendido", primary: true }]); return true; };
    let h; const inv = myInvite(); if (inv && (h = show("inv", inv.cid, "🤝 Invitación a cooperativa", `<p>Te invitan a una misión cooperativa con <b>${inv.members.filter(id => id !== me.id).map(id => esc(nameOf(id))).join(" y ")}</b>.</p><p class="small muted">Acepta o rechaza en tu expediente. Rechazar no cuesta nada.</p>`))) return h;
    const m = me.mission && mById(g, me.mission.mid);
    if (m && (h = show("ind", inst(me.mission), "🕵️ Nueva misión individual", missionCard(g, m, "", { param: me.mission.param })))) return h;
    const m2 = me.mission2 && mById(g, me.mission2.mid);
    if (m2 && (h = show("ind2", inst(me.mission2), "🕵️ Misión extra", missionCard(g, m2, "", { slot: "ind2" })))) return h;
    const c = myCoop();
    if (c) { const cm = mById(g, c.mid), ro = (c.roleOf || c.roles || {})[me.id]; if ((h = show("coop", c.cid, "🤝 ¡Cooperativa en marcha!", `${missionCard(g, cm, `<p class="partners">Con: <b>${c.members.filter(id => id !== me.id).map(id => esc(nameOf(id))).join(" y ")}</b></p>${ro != null && cm.roles ? `<p class="role"><b>Tu parte:</b> ${esc(cm.roles[ro])}</p>` : ""}`, { role: ro })}<p class="muted small">Tienen ${cm.mins || 15} minutos. Tu misión individual sigue activa.</p>`))) return h; }
    const s = me.special && mById(g, me.special.mid);
    if (s && (h = show("spec", inst(me.special), "⭐ Misión especial", `${missionCard(g, s, "", { param: me.special.param })}<p class="muted small">Tienes ${s.mins || 15} minutos.</p>`))) return h;
    const myT = activeMasters(g).find(x => x.holder === me.id);
    if (modOn(g, "master") && myT && (h = show("master", myT.xid, `👑 Ahora eres ${esc(myT.name)}`, `<p>${esc(myT.instr)}</p>${myT.params ? `<p><b>Parámetros:</b> ${esc(myT.params)}</p>` : ""}<p class="small muted">Tu título es público durante ${Math.round((myT.until - myT.at) / 60000)} minutos.</p>`))) return h;
    const newR = activeRules(g).filter(r => r.at > (me.joinedAt || 0)).sort((a, b) => b.at - a.at)[0];
    if (modOn(g, "rules") && newR && (h = show("rule", newR.rid, `📜 Nueva regla global #${newR.num}`, `${ruleVis(g, me, newR, false).show ? `<p class="big">${esc(newR.text)}</p>` : ""}<p class="small muted">Vale para todos durante ${Math.round((newR.until - newR.at) / 60000)} minutos. Tienes ${newR.grace} segundos de gracia. Después ${esc(VIS_TXT[(newR.vis || {}).mode] || "")}${(newR.vis || {}).mode === "limited" ? ": la puedes consultar cada cierto tiempo en «Público»" : ""}.</p>`))) return h;
    const a = g.activity; if (modOn(g, "act") && a && (h = show("act", a.aid, `🎲 Actividad: ${esc(a.name)}`, `<p>${esc(a.instr)}</p><p class="small">${a.parts.includes(me.id) ? "<b>¡Participas!</b>" : "No participas en esta."} Ganar +${a.reward} · Perder −${a.penalty}</p>`))) return h;
    const evs = (g.events || []).filter(e => e.at > (me.joinedAt || 0) - 60000), lastEv = evs[evs.length - 1];
    if (modOn(g, "events") && lastEv && Date.now() - lastEv.at < 20 * 60000 && (h = show("ev", lastEv.id, `⚡ Evento: ${esc(EVENTS[lastEv.type].name)}`, `<p>${esc(EVENTS[lastEv.type].desc)}${lastEv.until ? ` Dura ${Math.round((lastEv.until - lastEv.at) / 60000)} minutos.` : ""}</p>`))) return h;
    const seenN = ls.get(sk("notes")) || [], freshN = (me.notes || []).filter(n => !seenN.includes(n.id));
    if (freshN.length && quiet) return "notes:" + freshN.map(n => n.id).join();
    if (freshN.length) { ls.set(sk("notes"), (me.notes || []).map(n => n.id)); buzz(); modal("📩 Mensaje de la agencia", freshN.map(n => `<p>${esc(n.txt)}</p>`).join(""), [{ label: "Entendido", primary: true }]); return true; }
    const seenRes = ls.get(sk("res")) || [];
    const fresh = Object.entries(me.res || {}).filter(([id, v]) => !seenRes.includes(id) && !v.quiet);
    if (fresh.length) { ls.set(sk("res"), Object.keys(me.res || {})); fresh.forEach(([id, v]) => { const r = (me.reqs || []).find(x => x.id === id); const what = r ? ({ acc: "Tu acusación", claim: "Tu misión", power: "Tu compra", report: "Tu reporte", rulemaker: "Tu regla", freeskip: "Tu cambio", ruleview: "Tu consulta" }[r.t] || "Tu solicitud") : "Solicitud"; toast(`${what}: ${v.ok ? "✅" : "❌"} ${v.note}`); }); }
    return false;
  }
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(150); } catch (e) {} };

  // ======================= GAME MASTER =======================
  function gmHTML() {
    const subs = [["reqs", `Solicitudes${pendingCount() ? " · " + pendingCount() : ""}`], ["game", "Partida"], ["mods", "Módulos"], ["cfg", "Ajustes"]];
    const es = g.status === "play" ? endStatus(g, players) : null;
    return `<section class="panel"><div class="phead"><h2>Partida ${esc(code)}</h2><span class="pill">${g.status === "lobby" ? "En espera" : isClosing(g) ? "Cerrando" : gPaused(g) ? "En pausa" : "En curso"}${g.startedAt ? ` · ⏱ ${fmtT(Math.floor(gameClock(g) / 1000))}` : ""}</span></div>
        ${!leader && g.status !== "lobby" ? `<div class="spect"><b>👀 Otro aparato está dirigiendo esta partida.</b><span class="small muted">Aquí puedes validar y usar el panel normal. Si el otro aparato se apaga o se cierra, este toma el control solo en menos de un minuto.</span><button type="button" class="small" data-gm="takeover">Dirigir desde este aparato</button></div>` : ""}
        ${(g.v || 2) < 4 ? `<p class="pending small">⚠️ Esta partida se creó con una versión anterior. Para usar todo lo nuevo, crea una partida nueva.</p>` : ""}
        ${g.status === "lobby" ? `<p class="muted small">Los jugadores abren esta página y escriben el código <b>${esc(code)}</b>.</p><button type="button" class="primary wide" data-gm="start" ${players.length < 2 ? "disabled" : ""}>▶ Iniciar operación (${players.length} agentes)</button>` : ""}
        ${g.status === "play" ? `<button type="button" class="wide ${gPaused(g) ? "primary" : ""}" data-gm="gpause">${gPaused(g) ? "▶ Reanudar la partida" : "⏸ Pausa global (detiene todos los relojes)"}</button>` : ""}
        ${isClosing(g) ? `<p class="pending">🏁 Cerrando con revisión: quedan ${pendingAll(players)} solicitudes. Se cierra sola cuando no haya pendientes.</p><button type="button" class="danger" data-gm="endnow">Cerrar ya</button>` : ""}
        ${es && g.endTriggered && !g.endDismissed && g.status === "play" ? `<div class="endbar"><b>🏁 Se cumplió la condición de fin${es.timeMet ? " (tiempo)" : ""}${es.ptsMet ? " (puntos)" : ""}.</b><div class="row"><button type="button" class="danger" data-gm="end">Terminar ahora</button><button type="button" data-gm="extend">Extender</button>${numIn("extMin", 15, 56)}<span class="small muted">min</span><button type="button" class="ghost" data-gm="dismiss">Seguir sin límite</button></div></div>` : ""}</section>
      <div class="tabs four">${subs.map(([k, l]) => `<button type="button" data-gsub="${k}" class="${gsub === k ? "on" : ""}">${l}</button>`).join("")}</div>
      ${gsub === "reqs" ? gmReqsHTML() : gsub === "game" ? gmGameHTML() : gsub === "mods" ? gmModsHTML() : gmCfgHTML()}`;
  }
  const allPend = t => players.flatMap(p => pendingReqs(p).filter(r => r.t === t).map(r => ({ p, r }))).sort((a, b) => a.r.at - b.r.at);
  const resBtns = (p, r, list) => `<div class="row">${list.map(([d, l, cls]) => `<button type="button" class="${cls || ""}" data-res="${esc(p.id)}|${esc(r.id)}|${d}">${l}</button>`).join("")}</div>`;
  function gmReqsHTML() {
    const claims = allPend("claim"), accs = allPend("acc"), reps = allPend("report"), rms = allPend("rulemaker"), fss = allPend("freeskip"), rvs = allPend("ruleview");
    const invites = (g.coops || []).filter(c => c.state === "invite");
    const claimHTML = ({ p, r }) => {
      const c = r.k === "coop" && (g.coops || []).find(x => x.cid === r.cid), m = r.k === "coop" ? mById(g, (c || {}).mid) : mById(g, r.mid);
      const instKey = r.k === "coop" ? r.cid : r.inst, team = c ? c.members : [p.id];
      const earlierAcc = accs.some(a => a.r.at < r.at && (a.r.snap || []).some(s => s.inst === instKey));
      const prog = m && m.trk && m.trk.target ? progOfAll(instKey, team) : null;
      return `<li class="req"><p><b>${esc(p.name)}</b> dice que completó ${r.k === "coop" ? "la cooperativa" : r.k === "spec" ? "la especial" : "la misión"} <b>${esc(m ? m.name : "?")}</b> <span class="muted small">· ${hhmm(r.at)}</span></p>${m ? `<p class="small muted">${esc(m.obj)} · ${TYPE_TXT[ptype(g, m.id)]} · ${m.pts} pts${prog != null ? ` · progreso ${prog}/${m.trk.target}` : ""}</p>${m.equiv ? `<p class="small muted">Equivalencias: ${esc(m.equiv)}</p>` : ""}` : ""}
        ${earlierAcc ? `<p class="pending small">⚠️ Hay una acusación anterior sobre esta misión: resuélvela primero.</p>` : ""}
        ${m && m.acc ? `<label class="small">Cómplice involuntario (+${m.acc.pts} pts, +${m.acc.cr} cr)<select id="cpl-${esc(r.id)}"><option value="">Nadie</option>${players.filter(x => !team.includes(x.id) && x.id !== g.gmPid).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select></label>` : ""}
        ${m && m.direct === "bonificacion_indirecta" ? `<label class="check small"><input type="checkbox" id="ind-${esc(r.id)}"><span>Lo logró de forma indirecta (+50; no se suma al bono de sigilo)</span></label>` : ""}
        <div class="row"><button type="button" class="primary" data-res="${esc(p.id)}|${esc(r.id)}|ok" ${earlierAcc ? "disabled" : ""}>Aprobar</button><button type="button" data-res="${esc(p.id)}|${esc(r.id)}|no">Rechazar</button></div></li>`; };
    const accHTML = ({ p, r }) => { const TT = P(r.target);
      return `<li class="req"><p><b>${esc(p.name)}</b> acusa a <b>${esc(TT ? TT.name : "?")}</b> <span class="muted small">· ${hhmm(r.at)}</span></p><p>«${esc(r.text)}»</p><p class="small muted">Sospecha porque: ${esc(r.why || "—")}</p>
        <p class="small"><b>Misiones activas de ${esc(TT ? TT.name : "?")} al momento de la acusación:</b></p>
        ${(r.snap || []).length ? r.snap.map(s => { const m = mById(g, s.mid); return `<div class="snap"><p class="small"><b>${esc(KIND_TXT[s.slot] || s.slot)}:</b> ${esc(m.name)} — ${esc(m.obj)}<br>${TYPE_TXT[ptype(g, s.mid)]} · ${m.pts} pts${(g.discovered || []).includes(s.inst) ? " · <b>ya descubierta</b>" : ""}</p><button type="button" class="small" data-res="${esc(p.id)}|${esc(r.id)}|hit:${s.slot}">Correcta: era esta</button></div>`; }).join("") : `<p class="small muted">No tenía misiones activas.</p>`}
        ${resBtns(p, r, [["wrong", "Incorrecta"], ["ambig", "Demasiado ambigua"]])}</li>`; };
    const repHTML = ({ p, r }) => { const ref = r.kind === "rule" ? (g.rules || []).find(x => x.rid === r.ref) : (g.masters || []).find(x => x.xid === r.ref);
      const dup = reps.filter(o => o.r.id !== r.id && o.r.target === r.target && o.r.ref === r.ref && Math.abs(o.r.at - r.at) < 120000 && o.r.at < r.at).length;
      if (dup) return ""; const graceTxt = ref && inGrace(ref, r.at) ? `<p class="pending small">Ocurrió en el período de gracia: no debería sancionarse.</p>` : "";
      return `<li class="req"><p><b>${esc(p.name)}</b> reporta a <b>${esc(nameOf(r.target))}</b> por ${ref ? (r.kind === "rule" ? `la Regla #${ref.num}` : `el título ${esc(ref.name)}`) : "algo que ya terminó"} <span class="muted small">· ${hhmm(r.at)}</span></p>
        ${ref ? `<p class="small muted">${esc(ref.text || ref.instr)}</p>` : ""}${r.text ? `<p class="small">«${esc(r.text)}»</p>` : ""}${graceTxt}
        <div class="row"><label class="small">Sanción<input id="pen-${esc(r.id)}" type="tel" value="${ref ? ref.penalty : cfg(g, "report.penalty")}" style="width:64px"></label><button type="button" class="primary" data-res="${esc(p.id)}|${esc(r.id)}|ok">Aplicar sanción</button><button type="button" data-res="${esc(p.id)}|${esc(r.id)}|no">Rechazar</button></div></li>`; };
    const rmHTML = ({ p, r }) => `<li class="req"><p><b>${esc(p.name)}</b> compró Rule Maker (${r.cost} cr) · ${r.mins} min · sanción −${r.penalty}</p>
      <textarea id="rmt-${esc(r.id)}" data-keep rows="2" maxlength="140">${esc(r.text)}</textarea>
      ${resBtns(p, r, [["activate", "Aprobar y activar", "primary"], ["bank", "Guardar en el banco"], ["no", "Rechazar y devolver"]])}</li>`;
    const fsHTML = ({ p, r }) => { const m = mById(g, r.mid); return `<li class="req"><p><b>${esc(p.name)}</b> pide cambiar sin penalización <b>${esc(m ? m.name : "?")}</b>: ${esc(r.reason || "")}</p>${resBtns(p, r, [["ok", "Aprobar", "primary"], ["no", "Rechazar"]])}</li>`; };
    const rvHTML = ({ p, r }) => { const rr = (g.rules || []).find(x => x.rid === r.rule); return `<li class="req"><p><b>${esc(p.name)}</b> pide consultar la Regla #${rr ? rr.num : "?"}</p>${resBtns(p, r, [["ok", "Mostrársela", "primary"], ["no", "Negar"]])}</li>`; };
    const propHTML = x => { const card = MASTERS.concat(g.customMasters || []).find(c => c.id === x.card) || {}; return `<li class="req"><p>Propuesta automática: <b>${esc(card.name)}</b> para <b>${esc(nameOf(x.holder))}</b></p><p class="small muted">${esc(card.instr || "")}</p>
      <div class="row"><select id="mph-${x.pid}">${players.filter(p => !p.out).map(p => opt(p.id, p.name, x.holder)).join("")}</select><button type="button" class="primary" data-mprop="${x.pid}|ok">Aprobar</button><button type="button" data-mprop="${x.pid}|no">Rechazar</button></div></li>`; };
    const sec = (title, list, html, help = "") => `<section class="panel"><div class="phead"><h2>${title}</h2><span class="count">${list.length}</span></div>${list.length ? `<ul class="reqs">${list.map(html).join("")}</ul>` : `<p class="muted small">Nada pendiente.</p>`}${help}</section>`;
    return sec("Misiones por validar", claims, claimHTML)
      + sec("Acusaciones", accs, accHTML, `<p class="muted small">Se resuelven en orden de llegada. Si la misión ya no estaba activa, el intento se devuelve.</p>`)
      + (reps.length || modOn(g, "rules") || modOn(g, "master") ? sec("🚨 Reportes públicos", reps, repHTML, `<p class="muted small">Los reportes repetidos del mismo hecho se fusionan. El Rule Shield se aplica solo.</p>`) : "")
      + (rms.length ? sec("📜 Reglas de jugadores (Rule Maker)", rms, rmHTML) : "")
      + (fss.length ? sec("Cambios sin penalización", fss, fsHTML) : "")
      + (rvs.length ? sec("Consultas de reglas", rvs, rvHTML) : "")
      + ((g.masterProps || []).length ? sec("👑 Títulos por aprobar", g.masterProps, propHTML) : "")
      + (invites.length ? `<section class="panel"><h2>🤝 Invitaciones en curso</h2><ul class="reqs">${invites.map(c => { const m = mById(g, c.mid), choose = m.roleSel === "eleccion_unica_o_gm";
          return `<li class="req"><p><b>${esc(m.name)}</b> · ${T(c.inviteUntil, g)}</p>${c.members.map(id => `<div class="row small"><span>${esc(nameOf(id))}: ${(c.accepted || {})[id] ? "✅ aceptó" : "⏳"}</span>${choose ? `<select data-role="${esc(c.cid)}|${esc(id)}"><option value="">Papel…</option>${m.roles.map((r, i) => opt(i, `${"ABC"[i]}: ${r.slice(0, 40)}`, (c.roleOf || {})[id])).join("")}</select>` : ""}</div>`).join("")}
            <button type="button" class="ghost small" data-cancoop="${esc(c.cid)}">Cancelar invitación</button></li>`; }).join("")}</ul></section>` : "");
  }
  const progOfAll = (k, members) => members.reduce((n, id) => n + (((P(id) || {}).prog || {})[k] || {}).n || 0, 0);
  function gmGameHTML() {
    const free = allMissions(g).filter(m => !(g.used || []).includes(m.id)), act = (g.coops || []).filter(c => c.state === "active");
    const mOpt = m => `<option value="${esc(m.id)}">${(g.used || []).includes(m.id) ? "↺ " : ""}${esc(m.id)} · ${esc(m.name)} (${m.pts}${m.mins ? `, ${m.mins} min` : ""})${m.prereq && m.prereq.length ? " ✎" : ""}</option>`;
    return `<section class="panel"><h2>Fase de la velada</h2><select data-gmv="phase">${Object.entries(PHASES).map(([k, l]) => opt(k, l, g.phase || "cualquiera")).join("")}</select>
        <p class="muted small">Solo se asignan automáticamente las misiones que corresponden a esta fase.</p></section>
      <section class="panel"><div class="phead"><h2>Agentes</h2><button type="button" class="ghost" data-gm="pts">${showPts ? "Ocultar saldos" : "Ver saldos"}</button></div>
        <ul class="plist">${players.map(p => { const c = activeCoop(g, p.id); return `<li><div style="min-width:0"><div class="nm">${esc(p.name)}${p.id === g.gmPid ? " (GM)" : ""}${p.bot ? " 🤖" : ""}${p.out ? " (fuera)" : ""}${players.some(q => q.id !== p.id && nameKey(q.name) === nameKey(p.name)) ? ` <span class="pend small">⚠️ nombre repetido</span>` : ""}</div>
          <div class="rl">${p.mission ? "Individual" : "Sin individual"}${p.mission2 ? " · extra" : ""}${c ? (c.state === "invite" ? " · invitado" : " · cooperativa") : ""}${p.special ? " · especial" : ""}${activeMasters(g).some(x => x.holder === p.id) ? " · 👑" : ""}${showPts ? ` · <b>${totalPts(p)} pts · ${totalCr(p)} cr</b>` : ""}</div></div>
          <div class="row">${p.mission ? `<button type="button" class="ghost small" data-cancel="${esc(p.id)}">Cancelar misión</button>` : ""}${showPts ? `<button type="button" class="ghost small" data-adj="${esc(p.id)}|pts">± pts</button><button type="button" class="ghost small" data-adj="${esc(p.id)}|cr">± cr</button>` : ""}${p.bot ? `<a class="btn small" href="${esc(asLink(code, p.id))}" target="_blank" rel="noopener">Jugar como</a>` : ""}${p.id !== g.gmPid ? `<button type="button" class="ghost small" data-kick="${esc(p.id)}" aria-label="Quitar a ${esc(p.name)}">✕ Quitar</button>` : ""}</div></li>`; }).join("")}</ul>
        ${showPts ? `<details data-k="tx"><summary class="small">Movimientos de créditos de todos</summary><ul class="hist">${players.flatMap(p => (p.tx || []).map(t => ({ ...t, who: p.name }))).sort((a, b) => b.at - a.at).slice(0, 60).map(t => `<li><span>${hhmm(t.at)} · ${esc(t.who)}: ${esc(t.what)}</span><span>${t.cr > 0 ? "+" : ""}${t.cr} cr</span></li>`).join("")}</ul></details>` : ""}</section>
      ${modOn(g, "secret") ? `<section class="panel"><h2>Asignación</h2>
        <label class="check"><input type="checkbox" data-gmc="autoAssign" ${g.autoAssign ? "checked" : ""}><span>Asignar misiones individuales automáticamente</span></label>
        <label class="check"><input type="checkbox" data-gmc="paused" ${g.paused ? "checked" : ""}><span>Pausar asignaciones (las misiones activas siguen)</span></label>
        <label class="check"><input type="checkbox" data-gmc="coopAuto" ${g.coopAuto ? "checked" : ""}><span>Cooperativas automáticas cada ${cfg(g, "coopEvery")} min</span></label>
        <label class="check"><input type="checkbox" data-gmc="specAuto" ${g.specAuto ? "checked" : ""}><span>Especiales automáticas cada ${cfg(g, "specEvery")} min</span></label>
        <p class="muted small">Quedan ${free.filter(m => m.type === "ind").length} individuales, ${free.filter(m => m.type === "coop").length} cooperativas y ${free.filter(m => m.type === "spec").length} especiales sin usar. (Los minutos se cambian en Ajustes.)</p>
        <h3>Asignar individual a mano</h3><div class="row"><select id="manP" data-keep>${players.map(p => opt(p.id, p.name)).join("")}</select><select id="manM" data-keep>${allMissions(g).filter(m => m.type === "ind").map(mOpt).join("")}</select></div>
        <div class="row"><input id="manX" data-keep maxlength="60" placeholder="Dato para la misión (obligatorio en las ✎)" style="flex:1"><button type="button" data-gm="manual">Asignar</button></div>
        <p class="muted small">↺ = ya usada. ✎ = necesita un dato tuyo (palabra, objeto…). Si el jugador tenía una, se cancela sin penalización.</p></section>
      <section class="panel"><div class="phead"><h2>Cooperativas</h2><span class="count">${act.length} activas</span></div>
        ${act.map(c => `<p class="small"><b>${esc(mById(g, c.mid).name)}</b> · ${c.members.map(id => esc(nameOf(id))).join(", ")} · ${T(c.endsAt, g)} <button type="button" class="ghost small" data-cancoop="${esc(c.cid)}">Cancelar</button></p>`).join("")}
        <div class="row"><select id="coopM" data-keep><option value="">Al azar (2: 70% · 3: 30%)</option>${free.filter(m => m.type === "coop" && !(m.prereq && m.prereq.length)).map(m => `<option value="${esc(m.id)}">${esc(m.id)} · ${esc(m.name)} (${m.size} personas)</option>`).join("")}</select><button type="button" data-gm="coop">Invitar</button></div>
        <p class="muted small">Se envía una invitación privada; empieza cuando todos aceptan.</p></section>
      <section class="panel"><h2>Misión especial</h2>
        <div class="row"><select id="spP" data-keep>${players.filter(p => !p.special).map(p => opt(p.id, p.name)).join("")}</select><select id="spM" data-keep>${free.filter(m => m.type === "spec").map(mOpt).join("")}</select></div>
        <div class="row"><input id="spX" data-keep maxlength="60" placeholder="Dato (obligatorio en las ✎)" style="flex:1"><button type="button" data-gm="spec">Activar</button></div></section>` : `<section class="panel"><p class="muted small">Las misiones secretas están desactivadas (Módulos).</p></section>`}
      ${modOn(g, "events") ? `<details class="panel" data-k="ev"><summary>⚡ Eventos globales</summary>
        <div class="evbtns">${Object.entries(EVENTS).filter(([k]) => k !== "regla" || modOn(g, "rules")).map(([k, e]) => `<button type="button" data-ev="${k}">${esc(e.name)}<span class="small muted">${esc(e.desc)}${e.mins ? ` (${e.mins} min)` : ""}</span></button>`).join("")}</div>
        <div class="row"><label class="small">Minutos de Black Friday${numIn("bfMin", 10, 70)}</label><label class="small">Puntos de Última oportunidad${numIn("ulPts", 100, 80)}</label></div>
        ${(g.events || []).length ? `<ul class="hist">${g.events.slice().reverse().map(e => `<li><span>${esc(EVENTS[e.type].name)} · ${hhmm(e.at)}</span><span>${e.until ? (e.until > Date.now() ? "activo" : "terminó") : "aplicado"}</span></li>`).join("")}</ul>` : ""}</details>` : ""}
      <details class="panel" data-k="sim"><summary>🤖 Simulador</summary><p class="muted small">Agrega jugadores de prueba y usa «Jugar como» para ver su pantalla.</p>
        <div class="row">${numIn("botN", 4, 60)}<button type="button" data-gm="bots">Agregar bots</button>${players.some(p => p.bot) ? `<button type="button" class="ghost" data-gm="nobots">Quitar bots</button>` : ""}</div>
        <label class="check"><input type="checkbox" data-gmc="botAuto" ${g.botAuto ? "checked" : ""}><span><b>Bots automáticos:</b> reportan misiones, aceptan cooperativas, acusan, compran, consultan reglas y reportan infracciones solos, para que veas llegar solicitudes a tu panel.</span></label>
        <label class="small">Ritmo de los bots<select data-gmv="botPace" style="width:auto">${opt("lento", "Lento", g.botPace || "normal")}${opt("normal", "Normal", g.botPace || "normal")}${opt("rapido", "Rápido", g.botPace || "normal")}</select></label>
        <p class="muted small">Los bots solo actúan mientras tengas abierto tu panel en este celular. Tú sigues decidiendo todo: aprobar, rechazar, acusaciones correctas o no.</p></details>
      ${g.status === "play" ? `<section class="panel"><button type="button" class="danger wide" data-gm="end">🏁 Terminar partida y revelar resultados</button><button type="button" class="ghost" data-gm="review">Cerrar con revisión (congela acciones y espera las solicitudes pendientes)</button></section>` : ""}`;
  }
  function gmModsHTML() {
    const st = k => !modOn(g, k) ? "off" : modPaused(g, k) ? "paused" : "on";
    const custom = ls.get("sm-presets") || [];
    return `<section class="panel"><h2>Módulos</h2><p class="muted small">Actívalos, ponlos en pausa (se congelan sus relojes) o apágalos cuando quieras.</p>
        <ul class="plist">${Object.entries(MODULES).map(([k, l]) => `<li><span class="nm">${esc(l)}</span><select data-mod="${k}" style="width:auto">${opt("on", "✅ Activo", st(k))}${opt("paused", "⏸ En pausa", st(k))}${opt("off", "⛔ Apagado", st(k))}</select></li>`).join("")}</ul>
        <h3>Presets</h3><div class="row"><select id="presetSel" data-keep>${Object.entries(PRESETS).map(([k, p]) => opt(k, p.name)).join("")}${custom.map((p, i) => opt("u" + i, "⭐ " + p.name)).join("")}</select><button type="button" data-gm="preset">Aplicar</button></div>
        <div class="row"><input id="presetName" data-keep maxlength="30" placeholder="Nombre para guardar la configuración actual" style="flex:1"><button type="button" data-gm="savepreset">Guardar preset</button></div>
        ${custom.length ? `<p class="small muted">Tus presets (en este celular): ${custom.map((p, i) => `${esc(p.name)} <button type="button" class="ghost small" data-delpreset="${i}">✕</button>`).join(" · ")}</p>` : ""}</section>
      ${modOn(g, "act") ? actHTML() : ""}${modOn(g, "master") ? masterHTML() : ""}${modOn(g, "rules") ? rulesHTML() : ""}`;
  }
  function actHTML() {
    const a = g.activity, bank = ACTIVITIES.concat(g.customActs || []).filter(x => !(g.actOff || []).includes(x.id)), pts = [0, 25, 50, 100];
    if (a) return `<section class="panel"><div class="phead"><h2>🎲 Actividad en curso</h2>${a.pauseClocks ? `<span class="pill">relojes pausados</span>` : ""}</div><p><b>${esc(a.name)}</b> · ${esc(a.instr)}</p><p class="small muted">Ganar +${a.reward} · Perder −${a.penalty}</p>
      <ul class="plist">${a.parts.map(id => `<li><span>${esc(nameOf(id))}</span><span class="row small"><label class="check"><input type="checkbox" id="aw-${id}" data-keep><span>Ganó</span></label><label class="check"><input type="checkbox" id="al-${id}" data-keep><span>Perdió</span></label></span></li>`).join("")}</ul>
      <div class="row"><button type="button" class="primary" data-gm="actfinish">Terminar y repartir</button>${a.card === "A11" ? `<button type="button" data-gm="bomba">💣 Explotar bomba</button>` : ""}<button type="button" class="ghost" data-gm="actcancel">Cancelar sin puntos</button></div></section>`;
    return `<section class="panel"><h2>🎲 Activity Cards</h2>
      <label class="small">Actividad<select id="actCard" data-keep><option value="">Al azar</option>${bank.map(x => opt(x.id, `${x.name}`)).join("")}<option value="custom">✏️ Personalizada…</option></select></label>
      <div class="row"><input id="actCN" data-keep maxlength="40" placeholder="Nombre (si es personalizada)" style="flex:1"></div><textarea id="actCI" data-keep rows="2" maxlength="200" placeholder="Instrucciones (si es personalizada)"></textarea>
      <label class="small">Participantes<select id="actParts" data-keep>${opt("all", "Todos")}${opt("random", "Al azar")}${opt("manual", "Elegir")}</select></label>
      <div class="row small"><label class="small">¿Cuántos al azar?${numIn("actN", 3, 56)}</label></div>
      <div class="names small">${players.filter(p => !p.out).map(p => `<label class="check"><input type="checkbox" id="ap-${p.id}" data-keep><span>${esc(p.name)}</span></label>`).join("")}</div>
      <div class="row"><label class="small">Recompensa<select id="actRew" data-keep>${pts.map(n => opt(n, "+" + n, cfg(g, "act.reward"))).join("")}</select></label><label class="small">Penalización<select id="actPen" data-keep>${pts.map(n => opt(n, "−" + n, cfg(g, "act.penalty"))).join("")}</select></label></div>
      <label class="check small"><input type="checkbox" id="actPause" data-keep><span>Pausar los demás relojes mientras dura</span></label>
      <button type="button" class="primary" data-gm="actstart">▶ Iniciar actividad</button>
      <details data-k="actbank"><summary class="small">Banco de actividades</summary><ul class="hist">${ACTIVITIES.concat(g.customActs || []).map(x => `<li><span><b>${esc(x.name)}</b> <span class="small muted">${esc(x.instr)}</span></span><span class="row">${(g.customActs || []).some(c => c.id === x.id) ? `<button type="button" class="ghost small" data-actedit="${esc(x.id)}">Editar</button>` : ""}<button type="button" class="ghost small" data-actoff="${esc(x.id)}">${(g.actOff || []).includes(x.id) ? "Activar" : "Desactivar"}</button></span></li>`).join("")}</ul>
        <p class="small muted">Para crear una nueva, elige «Personalizada», escribe nombre e instrucciones y pulsa:</p><button type="button" class="small" data-gm="actsave">Guardar en el banco</button></details>
      ${(g.actLog || []).length ? `<details data-k="actlog"><summary class="small">Actividades jugadas (${g.actLog.length})</summary><ul class="hist">${g.actLog.slice().reverse().map(x => `<li><span>${esc(x.name)} · ${hhmm(x.at)}</span><span class="small">${x.state === "cancelada" ? "cancelada" : `${x.winners.map(nameOf).map(esc).join(", ") || "—"} ganaron`}</span></li>`).join("")}</ul></details>` : ""}</section>`;
  }
  function masterHTML() {
    const act = activeMasters(g), bank = MASTERS.concat(g.customMasters || []);
    return `<section class="panel"><div class="phead"><h2>👑 Master Cards</h2><span class="count">${act.length}/${cfg(g, "master.max")} · modo ${esc({ auto: "automático", approval: "con aprobación", manual: "manual", purchase: "solo compras" }[cfg(g, "master.mode")])}</span></div>
      ${act.map(x => `<div class="snap"><p class="small"><b>${esc(x.name)}</b> · ${esc(nameOf(x.holder))} · ${T(x.until, g)}${x.offer ? ` · ofrecido a ${esc(nameOf(x.offer.to))}` : ""}</p><p class="small muted">${esc(x.instr)}${x.params ? ` · Parámetros: ${esc(x.params)}` : ""}</p>
        <div class="row"><button type="button" class="ghost small" data-mend="${esc(x.xid)}|terminado">Terminar</button><button type="button" class="ghost small" data-mend="${esc(x.xid)}|consumido">Consumida</button><button type="button" class="ghost small" data-mext="${esc(x.xid)}">+5 min</button>
          <select id="mt-${x.xid}" style="width:auto">${players.filter(p => p.id !== x.holder && !p.out).map(p => opt(p.id, p.name)).join("")}</select><button type="button" class="ghost small" data-mtr="${esc(x.xid)}">Transferir</button></div></div>`).join("") || `<p class="muted small">Ningún título activo.</p>`}
      <h3>Activar título</h3><div class="row"><select id="mCard" data-keep><option value="">Al azar</option>${bank.filter(c => !(g.masterOff || []).includes(c.id) && (!c.needsRules || modOn(g, "rules"))).map(c => opt(c.id, c.name)).join("")}</select><select id="mHolder" data-keep><option value="">Jugador al azar</option>${players.filter(p => !p.out).map(p => opt(p.id, p.name)).join("")}</select></div>
      <div class="row"><input id="mParams" data-keep maxlength="60" placeholder="Parámetros (palabra prohibida, gesto, número…)" style="flex:1"><label class="small">Min${numIn("mMins", cfg(g, "master.mins"), 52)}</label><button type="button" data-gm="mstart">Activar</button></div>
      <details data-k="mbank"><summary class="small">Banco de títulos</summary><ul class="hist">${bank.map(c => `<li><span><b>${esc(c.name)}</b>${c.needsRules ? " <span class='small muted'>(requiere Moose Rules)</span>" : ""} <span class="small muted">${esc(c.instr)}</span></span><button type="button" class="ghost small" data-moff="${esc(c.id)}">${(g.masterOff || []).includes(c.id) ? "Activar" : "Desactivar"}</button></li>`).join("")}</ul>
        <div class="row"><input id="mcN" data-keep maxlength="30" placeholder="Nuevo título" style="flex:1"></div><textarea id="mcI" data-keep rows="2" maxlength="200" placeholder="Instrucciones"></textarea><button type="button" class="small" data-gm="msave">Crear título</button></details></section>`;
  }
  function rulesHTML() {
    const act = activeRules(g), bank = RULE_BANK.concat(g.customRules || []), vis = cfg(g, "rules.vis");
    return `<section class="panel"><div class="phead"><h2>📜 Moose Rules</h2><span class="count">${act.length}/${cfg(g, "rules.max")} activas</span></div>
      ${act.map(r => `<div class="snap"><p class="small"><b>Regla #${r.num}</b> · ${T(r.until, g)} · ${esc(VIS_TXT[(r.vis || {}).mode] || "")}${inGrace(r, Date.now()) ? " · en gracia" : ""}${r.creator ? ` · de ${esc(nameOf(r.creator))}` : ""}</p><p>${esc(r.text)}</p>
        <div class="row"><button type="button" class="ghost small" data-rend="${esc(r.rid)}">Terminar</button><button type="button" class="ghost small" data-rpub="${esc(r.rid)}">Mostrar a todos</button>
          <select id="rg-${r.rid}" style="width:auto">${players.filter(p => !p.out).map(p => opt(p.id, p.name)).join("")}</select><button type="button" class="ghost small" data-rgrant="${esc(r.rid)}">Mostrar a este</button>
          <select data-rvis="${esc(r.rid)}" style="width:auto">${Object.entries(VIS_TXT).map(([k, l]) => opt(k, l, (r.vis || {}).mode)).join("")}</select></div></div>`).join("") || `<p class="muted small">Ninguna regla activa.</p>`}
      <h3>Activar regla</h3><select id="rPick" data-keep><option value="">Al azar del banco</option>${bank.filter(r => !(g.ruleOff || []).includes(r.id) && !act.some(a => a.bankId === r.id)).map(r => opt(r.id, r.text)).join("")}<option value="custom">✏️ Escribir una…</option></select>
      <textarea id="rText" data-keep rows="2" maxlength="140" placeholder="Texto (si eliges escribir una)"></textarea>
      <div class="row"><label class="small">Visibilidad<select id="rVis" data-keep>${Object.entries(VIS_TXT).map(([k, l]) => opt(k, l, vis.mode)).join("")}</select></label><label class="small">Min${numIn("rMins", cfg(g, "rules.mins"), 52)}</label><label class="small">Sanción${numIn("rPen", cfg(g, "rules.penalty"), 52)}</label></div>
      <button type="button" data-gm="rstart">Activar regla</button>
      <details data-k="rbank"><summary class="small">Banco de reglas (${bank.length})</summary><ul class="hist">${bank.map(r => `<li><span class="small">${esc(r.text)}</span><button type="button" class="ghost small" data-roff="${esc(r.id)}">${(g.ruleOff || []).includes(r.id) ? "Activar" : "Desactivar"}</button></li>`).join("")}</ul>
        <button type="button" class="small" data-gm="rsave">Guardar el texto de arriba en el banco</button></details>
      ${(g.rules || []).filter(r => r.state !== "active").length ? `<details data-k="rlog"><summary class="small">Historial de reglas</summary><ul class="hist">${(g.rules || []).filter(r => r.state !== "active").slice().reverse().map(r => `<li><span class="small">#${r.num} ${esc(r.text)}</span><span class="small">${esc(r.state)}</span></li>`).join("")}</ul></details>` : ""}</section>`;
  }
  function gmCfgHTML() {
    const c = { inf: 0, prot: 0, bonus: 0 }; allMissions(g).forEach(m => c[ptype(g, m.id)]++);
    return `<section class="panel"><h2>⚙️ Ajustes de la partida</h2>
        <h3>Misiones</h3><p class="small muted">Peso de cada categoría al asignar individuales (se normaliza entre las disponibles).</p>
        <div class="row">${[["1", "Palabras"], ["2", "Acciones"], ["3", "Conversación"], ["4", "Cambio gratis"], ["5", "Ambiente"]].map(([k, l]) => cfgNum(g, "catWeights." + k, `${k}. ${l}`, 56)).join("")}</div>
        <div class="row">${cfgNum(g, "coopWeights.2", "Coop de 2 (%)", 56)}${cfgNum(g, "coopWeights.3", "Coop de 3 (%)", 56)}${cfgNum(g, "coopEvery", "Coop cada (min)", 56)}${cfgNum(g, "specEvery", "Especial cada (min)", 56)}${cfgNum(g, "inviteMins", "Invitación (min)", 56)}</div>
        <h3>👑 Master Cards</h3><div class="row">${cfgSel(g, "master.mode", "Modo", [["auto", "Automático"], ["approval", "Con aprobación"], ["manual", "Manual"], ["purchase", "Solo compras"]])}${cfgNum(g, "master.every", "Cada (min)", 52)}${cfgNum(g, "master.mins", "Dura (min)", 52)}${cfgNum(g, "master.max", "Máx. activos", 52)}${cfgNum(g, "master.perPlayer", "Por jugador", 52)}${cfgNum(g, "master.grace", "Gracia (s)", 52)}${cfgSel(g, "master.vis", "Instrucciones", [["permanent", "Visibles para todos"], ["holder", "Solo el titular"]])}</div>
        <h3>📜 Moose Rules</h3><div class="row">${cfgBool(g, "rules.auto", "Automáticas")}${cfgNum(g, "rules.every", "Cada (min)", 52)}${cfgNum(g, "rules.mins", "Dura (min)", 52)}${cfgNum(g, "rules.max", "Máx. activas", 52)}${cfgSel(g, "rules.overflow", "Si se llena", [["oldest", "Sustituir la más antigua"], ["wait", "Esperar"], ["gm", "Que decida el GM"]])}${cfgNum(g, "rules.penalty", "Sanción", 52)}${cfgNum(g, "rules.grace", "Gracia (s)", 52)}</div>
        <div class="row">${cfgSel(g, "rules.vis.mode", "Visibilidad", Object.entries(VIS_TXT))}${cfgNum(g, "rules.vis.interval", "Consultar cada (min)", 52)}${cfgNum(g, "rules.vis.window", "Ventana (s)", 52)}${cfgSel(g, "rules.vis.scope", "Enfriamiento", [["individual", "Individual (cada quien su reloj)"], ["global", "Global (ventanas comunes)"]])}</div>
        <h3>🎲 Actividades y reportes</h3><div class="row">${cfgNum(g, "act.reward", "Recompensa", 52)}${cfgNum(g, "act.penalty", "Penalización", 52)}${cfgNum(g, "report.penalty", "Sanción por reporte", 52)}${cfgNum(g, "report.cooldown", "Espera entre reportes (s)", 52)}</div>
        <h3>🏁 Fin de partida</h3><div class="row">${cfgBool(g, "end.timeOn", "Por tiempo")}${cfgNum(g, "end.minutes", "Minutos", 60)}${cfgBool(g, "end.ptsOn", "Por puntos")}${cfgNum(g, "end.target", "Meta", 64)}${cfgSel(g, "end.op", "Combinar", [["or", "Lo que pase primero (O)"], ["and", "Ambas (Y)"]])}${cfgSel(g, "end.policy", "Al cumplirse", [["manual", "Avisarme y decido"], ["review", "Cerrar con revisión"], ["immediate", "Cerrar de inmediato"]])}</div>
        <p class="small muted">El tiempo de juego no cuenta las pausas. La meta de puntos queda marcada aunque luego bajen.</p>
        <div class="row"><button type="button" class="primary" data-gm="savecfg">Guardar ajustes</button><button type="button" class="ghost" data-gm="resetcfg">Valores iniciales</button></div></section>
      <details class="panel" data-k="shopcfg"><summary>🛒 Precios, límites y artículos del Black Market</summary>
        <ul class="shop">${POWERS.map(pw => { const cc = powerCfg(g, pw.id); return `<li><div><b>${esc(pw.name)}</b> <span class="small muted">${esc(MODULES[pw.mod])}</span></div><div class="row"><label class="small">Precio${numIn("pr-" + pw.id, cc.price)}</label><label class="small">Límite (0 = sin)${numIn("lm-" + pw.id, cc.limit)}</label><label class="check small"><input type="checkbox" id="off-${pw.id}" data-keep ${cc.off ? "checked" : ""}><span>Quitar</span></label></div></li>`; }).join("")}
          <li><div><b>Caja misteriosa</b></div><div class="row"><label class="small">Precio${numIn("pr-box", BOX_PRICE(g))}</label><label class="small">Máx. por jugador${numIn("bx-max", BOX_MAX(g))}</label></div></li>
          <li><div><b>Probabilidad de premios de la caja</b> <span class="small muted">(peso)</span></div><div class="row">${BOX_PRIZES.map(b => `<label class="small">${esc(b.id)}${numIn("bw-" + b.id, boxW(g, b), 52)}</label>`).join("")}</div></li></ul>
        <button type="button" data-gm="saveshop">Guardar</button></details>
      <details class="panel" data-k="types" data-lazy="1"><summary>🏷️ Tipo de cada misión (${c.inf} / ${c.prot} / ${c.bonus})</summary>
        ${openSet.has("types") ? `<p class="muted small">Infiltración / Protegida / Bonificación. Solo tú y el dueño de la misión ven su tipo.</p><ul class="types">${allMissions(g).map(m => `<li><span class="small">${esc(m.id)} · ${esc(m.name)}</span><select data-type="${esc(m.id)}">${["inf", "prot", "bonus"].map(t => opt(t, TYPE_TXT[t], ptype(g, m.id))).join("")}</select></li>`).join("")}</ul>` : ""}</details>
      <details class="panel" data-k="custom"><summary>➕ Crear misión improvisada</summary>
        <input id="cuN" data-keep maxlength="40" placeholder="Nombre"><textarea id="cuO" data-keep rows="2" maxlength="200" placeholder="Objetivo"></textarea>
        <div class="row"><select id="cuP" data-keep>${[100, 200, 300, 500].map(n => opt(n, n + " pts")).join("")}</select><select id="cuT" data-keep>${["prot", "inf", "bonus"].map(t => opt(t, TYPE_TXT[t])).join("")}</select><button type="button" data-gm="custom">Crear</button></div></details>`;
  }
  const playersFresh = () => api.listPlayers(GID(code));
  function bindGM() {
    $$("[data-gsub]").forEach(b => b.onclick = () => { gsub = b.dataset.gsub; ls.set("sm-gsub", gsub); render(); });
    $$("[data-res]").forEach(b => b.onclick = () => { const [pid, id, d] = b.dataset.res.split("|"); const p = P(pid), r = (p.reqs || []).find(x => x.id === id);
      const extra = { accomplice: $("#cpl-" + id) ? $("#cpl-" + id).value || null : null, indirect: $("#ind-" + id) ? $("#ind-" + id).checked : false };
      if ($("#pen-" + id)) extra.penalty = Math.max(0, +$("#pen-" + id).value || 0);
      if ($("#rmt-" + id)) { extra.text = $("#rmt-" + id).value; clearDrafts("rmt-" + id); }
      b.disabled = true; resolveReq(code, g, players, p, r, d, extra); });
    $$("[data-mprop]").forEach(b => b.onclick = async () => { const [pid, d] = b.dataset.mprop.split("|"), x = (g.masterProps || []).find(y => y.pid === pid); if (!x) return;
      if (d === "no") return api.updateGame(GID(code), { masterProps: g.masterProps.filter(y => y.pid !== pid) });
      const r = await activateMaster(code, g, players, { card: x.card, holder: $("#mph-" + pid).value, origin: "aprobado", propId: pid }); toast(r.err || "Título activado"); });
    $$("[data-role]").forEach(s => s.onchange = () => { const [cid, pid] = s.dataset.role.split("|"), c = (g.coops || []).find(x => x.cid === cid); if (!c || s.value === "") return;
      const roleOf = { ...(c.roleOf || {}) }; Object.keys(roleOf).forEach(k => { if (roleOf[k] === +s.value && k !== pid) delete roleOf[k]; }); roleOf[pid] = +s.value; api.updateGame(GID(code), { coops: setCoop(g, cid, { roleOf }) }); });
    $$("[data-gmc]").forEach(c => c.onchange = () => api.updateGame(GID(code), { [c.dataset.gmc]: c.checked, ...(c.dataset.gmc === "coopAuto" && c.checked ? { lastCoopAt: Date.now() } : {}), ...(c.dataset.gmc === "specAuto" && c.checked ? { lastSpecAt: Date.now() } : {}) }));
    $$("[data-gmv]").forEach(s => s.onchange = () => api.updateGame(GID(code), { [s.dataset.gmv]: s.value }).then(() => toast(s.dataset.gmv === "phase" ? "Fase: " + PHASES[s.value] : "Guardado")));
    $$("[data-type]").forEach(s => s.onchange = () => api.updateGame(GID(code), { types: { ...(g.types || {}), [s.dataset.type]: s.value } }));
    $$("[data-kick]").forEach(b => b.onclick = () => { const p = P(b.dataset.kick); if (!p) return;
      const busyTxt = [p.mission && "una misión", activeCoop(g, p.id) && "una cooperativa", activeMasters(g).some(x => x.holder === p.id) && "un título"].filter(Boolean).join(", ");
      modal(`¿Quitar a ${esc(p.name)}?`, `<p>Se borra de la partida con sus puntos y su historial.${busyTxt ? ` Tenía ${busyTxt}: se cancela sin castigo para nadie.` : ""}</p><p class="small muted">Si era una entrada repetida, la persona sigue jugando con la otra.</p>`,
        [{ label: "Cancelar" }, { label: "Sí, quitar", primary: true, fn: () => void removeAgent(code, g, players, p.id).then(() => toast(`${p.name} ya no está en la partida`)) }]); });
    $$("[data-cancel]").forEach(b => b.onclick = () => { const p = P(b.dataset.cancel); modal("¿Cancelar su misión?", `Se cancela la misión individual de ${esc(p.name)} sin penalización.`, [{ label: "No" }, { label: "Sí, cancelar", primary: true, fn: () => void api.updatePlayer(GID(code), p.id, { mission: null, hist: hpush(p, { mid: p.mission.mid, kind: "ind", res: "cancelada", pts: 0 }) }) }]); });
    $$("[data-adj]").forEach(b => b.onclick = () => { const [pid, what] = b.dataset.adj.split("|"), p = P(pid);
      const v = prompt(`Ajustar ${what === "pts" ? "puntos" : "créditos"} de ${p.name} (ej. 50 o -50):`); const n = parseInt(v, 10); if (!n) return;
      if (what === "pts") api.updatePlayer(GID(code), p.id, { points: (p.points || 0) + n, hist: hpush(p, { kind: "adj", res: "ajuste", pts: n, note: "Game Master" }) });
      else api.updatePlayer(GID(code), p.id, { credits: (p.credits || 0) + n, tx: [...(p.tx || []), { id: rid(8), at: Date.now(), what: "Ajuste del Game Master", cr: n }] }); });
    $$("[data-cancoop]").forEach(b => b.onclick = () => { const c = (g.coops || []).find(x => x.cid === b.dataset.cancoop); const pt = {}; if (c.state === "active") c.members.forEach(id => { const p = P(id); if (p) pt[id] = { hist: hpush(p, { mid: c.mid, kind: "coop", res: "cancelada", pts: 0 }) }; });
      api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "cancelada" }), ...(c.state === "invite" ? { used: releaseMission(g, c.mid) } : {}) }, pt); });
    $$("[data-ev]").forEach(b => b.onclick = () => { const k = b.dataset.ev; modal(`¿Activar ${esc(EVENTS[k].name)}?`, `<p>${esc(EVENTS[k].desc)}</p>`, [{ label: "Cancelar" }, { label: "Activar", primary: true, fn: () => void fireEvent(code, g, players, k, { mins: k === "bf" ? Math.max(1, +$("#bfMin").value || 10) : undefined, amount: Math.max(0, +$("#ulPts").value || 100) }).then(err => toast(err || `${EVENTS[k].name} activado`)) }]); });
    $$("[data-mod]").forEach(s => s.onchange = () => { const k = s.dataset.mod, v = s.value, wasOff = !modOn(g, k);
      const hasStuff = (k === "rules" && activeRules(g).length) || (k === "master" && activeMasters(g).length);
      if (v === "on" && wasOff && hasStuff) return modal(`Reactivar ${esc(MODULES[k])}`, "Había elementos activos cuando lo apagaste. ¿Qué hago con ellos?", [{ label: "Descartarlos", fn: () => void setModuleState(code, g, players, k, "on", false) }, { label: "Reanudarlos", primary: true, fn: () => void setModuleState(code, g, players, k, "on", true) }]);
      setModuleState(code, g, players, k, v).then(() => toast(`${MODULES[k]}: ${v === "on" ? "activo" : v === "paused" ? "en pausa" : "apagado"}`)); });
    $$("[data-delpreset]").forEach(b => b.onclick = () => { const l = ls.get("sm-presets") || []; l.splice(+b.dataset.delpreset, 1); ls.set("sm-presets", l); render(); });
    // Actividades
    $$("[data-actoff]").forEach(b => b.onclick = () => { const id = b.dataset.actoff, off = g.actOff || []; api.updateGame(GID(code), { actOff: off.includes(id) ? off.filter(x => x !== id) : [...off, id] }); });
    $$("[data-actedit]").forEach(b => b.onclick = () => { const x = (g.customActs || []).find(c => c.id === b.dataset.actedit);
      modal("Editar actividad", `<label>Nombre<input data-mv="n" maxlength="40" value="${esc(x.name)}"></label><label>Instrucciones<textarea data-mv="i" rows="3" maxlength="200">${esc(x.instr)}</textarea></label>`, [{ label: "Cancelar" }, { label: "Guardar", primary: true, fn: (_, v) => void api.updateGame(GID(code), { customActs: setIn(g.customActs, "id", x.id, { name: v.n.trim() || x.name, instr: v.i.trim() || x.instr }) }) }]); });
    // Títulos
    $$("[data-mend]").forEach(b => b.onclick = () => { const [xid, st] = b.dataset.mend.split("|"); endMaster(code, g, xid, st); });
    $$("[data-mext]").forEach(b => b.onclick = () => { const x = activeMasters(g).find(y => y.xid === b.dataset.mext); api.updateGame(GID(code), { masters: setIn(g.masters, "xid", x.xid, { until: x.until + 5 * 60000 }) }); });
    $$("[data-mtr]").forEach(b => b.onclick = () => { const xid = b.dataset.mtr, to = $("#mt-" + xid).value; if (to) api.updateGame(GID(code), { masters: setIn(g.masters, "xid", xid, { holder: to, offer: null, at: Date.now() }) }).then(() => toast("Título transferido")); });
    $$("[data-moff]").forEach(b => b.onclick = () => { const id = b.dataset.moff, off = g.masterOff || []; api.updateGame(GID(code), { masterOff: off.includes(id) ? off.filter(x => x !== id) : [...off, id] }); });
    // Reglas
    $$("[data-rend]").forEach(b => b.onclick = () => endRule(code, g, b.dataset.rend, "terminada"));
    $$("[data-rpub]").forEach(b => b.onclick = () => { const r = activeRules(g).find(x => x.rid === b.dataset.rpub); api.updateGame(GID(code), { rules: setIn(g.rules, "rid", r.rid, { publicUntil: Date.now() + ((r.vis || {}).window || 15) * 1000 }) }).then(() => toast("Todos la ven unos segundos")); });
    $$("[data-rgrant]").forEach(b => b.onclick = () => { const r = activeRules(g).find(x => x.rid === b.dataset.rgrant), p = P($("#rg-" + r.rid).value); if (!p) return;
      api.updatePlayer(GID(code), p.id, { ruleGrant: { ...(p.ruleGrant || {}), [r.rid]: Date.now() + ((r.vis || {}).window || 15) * 1000 } }).then(() => toast(`${p.name} la ve unos segundos`)); });
    $$("[data-rvis]").forEach(s => s.onchange = () => { const r = activeRules(g).find(x => x.rid === s.dataset.rvis); api.updateGame(GID(code), { rules: setIn(g.rules, "rid", r.rid, { vis: { ...(r.vis || cfg(g, "rules.vis")), mode: s.value } }) }); });
    $$("[data-roff]").forEach(b => b.onclick = () => { const id = b.dataset.roff, off = g.ruleOff || []; api.updateGame(GID(code), { ruleOff: off.includes(id) ? off.filter(x => x !== id) : [...off, id] }); });
    $$("[data-gm]").forEach(b => b.onclick = async () => {
      const a = b.dataset.gm, now = Date.now();
      if (a === "start") await api.updateGame(GID(code), { status: "play", startedAt: now, lastCoopAt: now, lastSpecAt: now, lastRuleAt: now, lastMasterAt: now, gpause: { on: false, at: 0, total: 0 } });
      if (a === "gpause") await setGlobalPause(code, g, players, !gPaused(g));
      if (a === "takeover") { await leaseTick(true); toast(leader ? "Ahora este aparato dirige la partida" : "No se pudo tomar el control"); }
      if (a === "pts") { showPts = !showPts; render(); }
      if (a === "end") modal("¿Terminar la partida?", "Se revela la clasificación, todas las misiones y los premios. Las solicitudes pendientes no puntúan.", [{ label: "Cancelar" }, { label: "Terminar", primary: true, fn: () => void api.updateGame(GID(code), { status: "done", endedAt: Date.now() }) }]);
      if (a === "review") modal("¿Cerrar con revisión?", "Nadie podrá hacer nada nuevo. Cuando resuelvas las solicitudes pendientes, la partida se cerrará sola.", [{ label: "Cancelar" }, { label: "Cerrar", primary: true, fn: () => void api.updateGame(GID(code), { status: "closing", endTriggered: now }) }]);
      if (a === "endnow") await api.updateGame(GID(code), { status: "done", endedAt: now });
      if (a === "extend") { const n = Math.max(1, +$("#extMin").value || 15); await api.updateGame(GID(code), { endTriggered: null, endExtendUntil: gameClock(g) + n * 60000 }); toast(`Extendida ${n} minutos`); }
      if (a === "dismiss") await api.updateGame(GID(code), { endDismissed: true });
      if (a === "manual") { const p = P($("#manP").value), m = mById(g, $("#manM").value), x = ($("#manX").value || "").trim(); if (!p || !m) return;
        if (m.prereq && m.prereq.length && !x) return toast(`Esta misión necesita un dato: ${m.prereq.join(", ")}`);
        const patch = { mission: indInstance(m, x ? { param: x } : {}) }; if (p.mission) patch.hist = hpush(p, { mid: p.mission.mid, kind: "ind", res: "cancelada", pts: 0 });
        await api.batch(GID(code), { used: [...new Set([...(g.used || []), m.id])] }, { [p.id]: patch }); clearDrafts("manX"); toast(`Asignada a ${p.name}`); }
      if (a === "coop") { const err = await startCoop(code, g, players.filter(p => !p.out), $("#coopM").value || null); toast(err || "Invitación enviada"); }
      if (a === "spec") { const p = P($("#spP").value), m = mById(g, $("#spM").value), x = ($("#spX").value || "").trim(); if (!p || !m) return toast("Elige jugador y misión");
        if (m.prereq && m.prereq.length && !x) return toast(`Esta misión necesita un dato: ${m.prereq.join(", ")}`);
        await api.batch(GID(code), { used: [...new Set([...(g.used || []), m.id])] }, { [p.id]: { special: { mid: m.id, at: now, endsAt: now + (m.mins || 15) * 60000, ...(x ? { param: x } : {}) } } }); clearDrafts("spX"); toast(`Especial para ${p.name}`); }
      if (a === "preset") { const k = $("#presetSel").value, pr = k[0] === "u" ? (ls.get("sm-presets") || [])[+k.slice(1)] : PRESETS[k]; if (!pr) return;
        const mods = { ...MOD_DEFAULT, ...pr.mods }, modOff = { ...(g.modOff || {}) }; Object.keys(mods).forEach(m => { if (!mods[m] && modOn(g, m) && !modOff[m]) modOff[m] = now; });
        await api.updateGame(GID(code), { mods, modPause: {}, modOff, preset: pr.name, ...(pr.cfg ? { cfg: pr.cfg } : {}) }); toast(`Preset «${pr.name}» aplicado`); }
      if (a === "savepreset") { const n = ($("#presetName").value || "").trim(); if (!n) return toast("Ponle nombre");
        const l = ls.get("sm-presets") || []; l.push({ name: n, mods: { ...MOD_DEFAULT, ...(g.mods || {}) }, cfg: g.cfg || {} }); ls.set("sm-presets", l); clearDrafts("presetName"); render(); toast("Preset guardado en este celular"); }
      if (a === "savecfg") { const out = JSON.parse(JSON.stringify(g.cfg || {}));
        $$("[data-cfg]").forEach(el => { const path = el.dataset.cfg.split("."), last = path.pop(); let o = out; path.forEach(k => o = o[k] = o[k] && typeof o[k] === "object" ? o[k] : {});
          o[last] = el.dataset.kind === "num" ? Math.max(0, +el.value || 0) : el.dataset.kind === "bool" ? el.checked : el.value; });
        ["master.max", "master.perPlayer", "rules.max", "rules.vis.interval", "rules.vis.window", "rules.every", "master.every", "rules.mins", "master.mins", "coopEvery", "specEvery", "inviteMins"].forEach(pth => { const ks = pth.split("."), l = ks.pop(); let o = out; ks.forEach(k => o = o[k]); if (o && o[l] < 1) o[l] = 1; });
        $$("[data-cfg]").forEach(el => clearDrafts(el.id)); await api.updateGame(GID(code), { cfg: out }); toast("Ajustes guardados"); }
      if (a === "resetcfg") modal("¿Volver a los valores iniciales?", "Se borran tus ajustes de esta partida.", [{ label: "Cancelar" }, { label: "Sí", primary: true, fn: () => { $$("[data-cfg]").forEach(el => clearDrafts(el.id)); api.updateGame(GID(code), { cfg: {} }); } }]);
      if (a === "saveshop") { const shop = {}; POWERS.forEach(pw => shop[pw.id] = { price: Math.max(0, +$("#pr-" + pw.id).value || 0), limit: Math.max(0, +$("#lm-" + pw.id).value || 0), off: $("#off-" + pw.id).checked });
        const boxWeights = {}; BOX_PRIZES.forEach(bp => boxWeights[bp.id] = Math.max(0, +$("#bw-" + bp.id).value || 0));
        await api.updateGame(GID(code), { shop, boxPrice: Math.max(0, +$("#pr-box").value || 30), boxMax: Math.max(0, +$("#bx-max").value || 0), boxWeights }); toast("Guardado"); }
      if (a === "custom") { const n = ($("#cuN").value || "").trim(), o = ($("#cuO").value || "").trim(); if (!n || !o) return toast("Escribe nombre y objetivo");
        const pts = +$("#cuP").value, m = { id: "U" + rid(4).toUpperCase(), type: "ind", catId: 0, cat: "Improvisada", name: n, pts, cr: Math.round(pts / 10), ptype: $("#cuT").value, stealth: $("#cuT").value === "bonus" ? 50 : 0, accRew: $("#cuT").value === "inf" ? 100 : 50, obj: o, act: ["manual"], phases: ["cualquiera"], prereq: [], trk: { mode: "manual" } };
        await api.updateGame(GID(code), { custom: [...(g.custom || []), m] }); clearDrafts("cuN", "cuO"); toast("Misión creada (asígnala a mano)"); }
      if (a === "bots") { const k = Math.max(1, Math.min(12, +$("#botN").value || 4)), start = players.filter(p => p.bot).length; for (let i = 1; i <= k; i++) await api.addPlayer(GID(code), newPlayer(`Bot ${start + i}`, true)); toast(`${k} bots agregados`); }
      if (a === "nobots") for (const p of players.filter(x => x.bot)) await api.removePlayer(GID(code), p.id);
      // actividades
      if (a === "actstart") { const card = $("#actCard").value, pool = ACTIVITIES.concat(g.customActs || []).filter(x => !(g.actOff || []).includes(x.id)), live = players.filter(p => !p.out);
        let custom = null, id = card;
        if (card === "custom") { const n = ($("#actCN").value || "").trim(), i = ($("#actCI").value || "").trim(); if (!n || !i) return toast("Escribe nombre e instrucciones"); custom = { id: null, name: n, instr: i }; }
        else if (!card) { if (!pool.length) return toast("No hay actividades activas en el banco"); id = pool[rand(pool.length)].id; }
        const mode = $("#actParts").value; let parts = live.map(p => p.id);
        if (mode === "random") parts = shuffle(parts).slice(0, Math.max(2, Math.min(parts.length, +$("#actN").value || 3)));
        if (mode === "manual") parts = live.filter(p => $("#ap-" + p.id) && $("#ap-" + p.id).checked).map(p => p.id);
        if (parts.length < 2) return toast("Se necesitan al menos 2 participantes");
        await startActivity(code, g, players, { id, custom, parts, reward: +$("#actRew").value, penalty: +$("#actPen").value, pauseClocks: $("#actPause").checked });
        players.forEach(p => clearDrafts("aw-" + p.id, "al-" + p.id)); toast("Actividad iniciada"); }
      if (a === "bomba") { const pa = g.activity.parts, lo = pa[rand(pa.length)]; pa.forEach(id => { const l = $("#al-" + id), w = $("#aw-" + id); if (l) l.checked = drafts["al-" + id] = id === lo; if (w) w.checked = drafts["aw-" + id] = id !== lo; }); modal("💣 ¡BOOM!", `<p class="big">Explotó con ${esc(nameOf(lo))}</p>`, [{ label: "OK", primary: true }]); }
      if (a === "actfinish" || a === "actcancel") { const pa = g.activity.parts, w = pa.filter(id => $("#aw-" + id) && $("#aw-" + id).checked), l = pa.filter(id => $("#al-" + id) && $("#al-" + id).checked && !w.includes(id));
        await finishActivity(code, g, players, w, l, a === "actcancel"); pa.forEach(id => clearDrafts("aw-" + id, "al-" + id)); toast(a === "actcancel" ? "Actividad cancelada" : "Puntos repartidos"); }
      if (a === "actsave") { const n = ($("#actCN").value || "").trim(), i = ($("#actCI").value || "").trim(); if (!n || !i) return toast("Escribe nombre e instrucciones");
        await api.updateGame(GID(code), { customActs: [...(g.customActs || []), { id: "AU" + rid(4).toUpperCase(), name: n, instr: i }] }); clearDrafts("actCN", "actCI"); toast("Actividad guardada"); }
      // títulos
      if (a === "mstart") { const r = await activateMaster(code, g, players, { card: $("#mCard").value || null, holder: $("#mHolder").value || null, params: ($("#mParams").value || "").trim(), mins: Math.max(1, +$("#mMins").value || cfg(g, "master.mins")), origin: "gm", force: !!$("#mHolder").value });
        if (!r.err) clearDrafts("mParams"); toast(r.err || `${r.master.name} para ${nameOf(r.master.holder)}`); }
      if (a === "msave") { const n = ($("#mcN").value || "").trim(), i = ($("#mcI").value || "").trim(); if (!n || !i) return toast("Escribe nombre e instrucciones");
        await api.updateGame(GID(code), { customMasters: [...(g.customMasters || []), { id: "MU" + rid(4).toUpperCase(), name: n, instr: i, mins: cfg(g, "master.mins"), penalty: 25 }] }); clearDrafts("mcN", "mcI"); toast("Título creado"); }
      // reglas
      if (a === "rstart") { const pick = $("#rPick").value, text = ($("#rText").value || "").trim(); if (pick === "custom" && text.length < 4) return toast("Escribe la regla");
        const vis = { ...cfg(g, "rules.vis"), mode: $("#rVis").value };
        const r = await activateRule(code, g, players, { text: pick === "custom" ? text : null, bankPick: pick && pick !== "custom" ? pick : null, mins: Math.max(1, +$("#rMins").value || cfg(g, "rules.mins")), penalty: Math.max(0, +$("#rPen").value || 0), vis, origin: "gm" });
        if (!r.err && pick === "custom") clearDrafts("rText"); toast(r.err || `Regla #${r.rule.num} activa${r.replaced ? ` (sustituyó a la #${r.replaced.num})` : ""}`); }
      if (a === "rsave") { const text = ($("#rText").value || "").trim(); if (text.length < 4) return toast("Escribe la regla arriba"); await api.updateGame(GID(code), { customRules: [...(g.customRules || []), { id: "U" + rid(4).toUpperCase(), text }] }); clearDrafts("rText"); toast("Guardada en el banco"); }
    });
  }

  // ----- estadísticas de misiones (qué se saltó, completó o descubrió) -----
  function missionStats() {
    const st = {}, get = mid => st[mid] = st[mid] || { mid, asignada: 0, completada: 0, cambiada: 0, material: 0, incomoda: 0, abandonada: 0, descubierta: 0, expirada: 0, rechazada: 0 };
    players.forEach(p => (p.hist || []).forEach(e => { if (!e.mid || !mById(g, e.mid)) return; const x = get(e.mid);
      if (e.res === "completada") x.completada++;
      else if (e.res === "cambiada" || e.res === "interferida") x.cambiada++;
      else if (e.res === "cancelada" && e.note === "Falta de material") x.material++;
      else if (e.res === "cancelada" && e.note === "Me incomoda") x.incomoda++;
      else if (e.res === "abandonada") x.abandonada++;
      else if (e.res === "descubierta") x.descubierta++;
      else if (e.res === "expirada") x.expirada++; }));
    (g.coops || []).forEach(c => { if (!mById(g, c.mid)) return; if (c.state === "rechazada" || c.state === "sin respuesta") get(c.mid).rechazada++; });
    players.forEach(p => ["mission", "mission2", "special"].forEach(k => { const m = p[k]; if (m && mById(g, m.mid)) get(m.mid); }));
    return Object.values(st).map(x => ({ ...x, saltos: x.cambiada + x.material + x.incomoda + x.abandonada + x.rechazada }));
  }
  function missionStatsHTML() {
    const list = missionStats(), name = mid => esc((mById(g, mid) || {}).name || mid);
    const top = (f, n = 5) => list.filter(x => f(x) > 0).sort((a, b) => f(b) - f(a)).slice(0, n);
    const ul = (rows, f, detail) => rows.length ? `<ul class="hist">${rows.map(x => `<li><span>${name(x.mid)} <span class="small muted">${esc(x.mid)}</span>${detail ? `<br><span class="small muted">${detail(x)}</span>` : ""}</span><b>${f(x)}</b></li>`).join("")}</ul>` : `<p class="small muted">Ninguna.</p>`;
    const why = x => [x.cambiada && `${x.cambiada} cambio${x.cambiada > 1 ? "s" : ""}`, x.material && `${x.material} por falta de material`, x.incomoda && `${x.incomoda} por incomodidad`, x.abandonada && `${x.abandonada} abandono${x.abandonada > 1 ? "s" : ""}`, x.rechazada && `${x.rechazada} invitación rechazada`].filter(Boolean).join(" · ");
    return `<section class="panel"><h2>📊 Estadísticas de misiones</h2>
      <h3>Las más saltadas</h3>${ul(top(x => x.saltos), x => x.saltos, why)}
      <h3>Las más completadas</h3>${ul(top(x => x.completada), x => x.completada)}
      <h3>Las más descubiertas</h3>${ul(top(x => x.descubierta, 3), x => x.descubierta)}
      ${isGM ? `<button type="button" class="ghost" id="statsCsv">⬇️ Descargar todas las estadísticas (Excel/CSV)</button><p class="small muted">Guárdalo si quieres comparar entre fiestas: las partidas viejas se borran solas a los pocos días.</p>` : ""}</section>`;
  }
  function downloadStats() {
    const cols = [["mid", "ID"], ["name", "Misión"], ["tipo", "Tipo"], ["cat", "Categoría"], ["completada", "Completada"], ["saltos", "Saltada (total)"], ["cambiada", "Cambiada"], ["material", "Falta de material"], ["incomoda", "Incomodidad"], ["abandonada", "Abandonada"], ["rechazada", "Invitación rechazada"], ["descubierta", "Descubierta"], ["expirada", "Tiempo agotado"]];
    const rows = missionStats().map(x => { const m = mById(g, x.mid) || {}; return { ...x, name: m.name, tipo: { ind: "Individual", coop: "Cooperativa", spec: "Especial" }[m.type] || "", cat: m.cat }; }).sort((a, b) => b.saltos - a.saltos);
    const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const csv = "\ufeff" + [cols.map(c => q(c[1])).join(","), ...rows.map(r => cols.map(c => q(r[c[0]])).join(","))].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = `secret-missions-${code}-estadisticas.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ----- resultados -----
  function resultsHTML() {
    const rank = players.slice().sort((a, b) => totalPts(b) - totalPts(a)), places = RANKS(rank);
    const count = (p, f) => (p.hist || []).filter(f).length;
    const award = (title, desc, f) => { const best = Math.max(0, ...players.map(f)); const w = best > 0 ? players.filter(p => f(p) === best) : []; return `<li><b>${title}</b><span>${desc}</span><em>${w.length ? w.map(p => esc(p.name)).join(", ") + ` (${best})` : "—"}</em></li>`; };
    const powersUsed = p => (p.tx || []).filter(t => t.type === "buy" || t.type === "box").length;
    return `<section class="panel"><h2>🏆 Clasificación final</h2>${g.endNote ? `<p class="small muted">${esc(g.endNote)}</p>` : ""}<ol class="rank">${rank.map((p, i) => `<li class="${p.id === me.id ? "me" : ""}"><span>${places[i]}. ${esc(p.name)}${places.filter(x => x === places[i]).length > 1 ? " (empate)" : ""}</span><b>${totalPts(p)}</b></li>`).join("")}</ol></section>
      <section class="panel"><h2>Premios</h2><ul class="awards">
        ${award("Taskmaster", "Mayor puntuación", p => Math.max(0, totalPts(p)))}
        ${award("Undercover Agent", "Más misiones completadas", p => count(p, e => e.res === "completada"))}
        ${award("Sherlock Holmes", "Más acusaciones correctas", p => count(p, e => e.res === "acusación correcta"))}
        ${award("Agent of Chaos", "Más especiales completadas", p => count(p, e => e.kind === "spec" && e.res === "completada"))}
        ${award("Partner in Crime", "Más cooperativas completadas", p => count(p, e => e.kind === "coop" && e.res === "completada"))}
        ${award("Mission Impossible", "Más misiones abandonadas o cambiadas", p => count(p, e => e.res === "abandonada" || e.res === "cambiada"))}
        ${award("Black Market VIP", "Más compras en el Black Market", powersUsed)}
        ${award("Rule Breaker", "Más sanciones públicas", p => count(p, e => e.res === "infracción"))}
        ${award("Party Animal", "Más actividades ganadas", p => count(p, e => e.res === "actividad ganada"))}
      </ul></section>
      <section class="panel"><h2>Estadísticas</h2><ul class="hist">${rank.map(p => `<li><span>${esc(p.name)}</span><span class="small">${count(p, e => e.res === "completada")} completadas · ${count(p, e => e.kind === "acc")} acusaciones (${count(p, e => e.res === "acusación correcta")} ✓) · ${powersUsed(p)} compras · ${count(p, e => e.res === "infracción")} sanciones · ${totalCr(p)} cr sin usar</span></li>`).join("")}</ul>
        ${(g.rules || []).length ? `<p class="small muted">Reglas usadas: ${(g.rules || []).length} · Títulos: ${(g.masters || []).length} · Actividades: ${(g.actLog || []).length}</p>` : ""}</section>
      ${missionStatsHTML()}
      <section class="panel"><h2>Expedientes revelados</h2>${rank.map(p => `<details><summary><b>${esc(p.name)}</b> · ${totalPts(p)} pts</summary>${histHTML(p)}</details>`).join("")}</section>
      ${isGM ? `<button type="button" class="ghost" id="reopen">Reabrir la partida</button>` : ""}`;
  }

  app().innerHTML = `<div class="narrow"><div class="panel wait"><div class="pulse"></div><p>Abriendo expediente…</p></div></div>`;
  unsubs.push(api.watchGame(GID(code), x => { g = x; ld.g = true; render(); }));
  unsubs.push(api.watchPlayers(GID(code), l => { players = l.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)); ld.p = true; render(); }));
  const tick = setInterval(() => {
    if (g && !gPaused(g)) $$("[data-ends]").forEach(el => el.textContent = fmtT(secsLeft(+el.dataset.ends)));
    if (isGM) leaseTick();
    if (isGM && leader && ld.g && ld.p && g) { director(code, g, players); botPilot(code, g, players); }
    if (g && me && !$(".modal") && visSig() !== lastSig) render();
  }, 1000);
  unsubs.push(() => clearInterval(tick));
  const onClosed = () => { if (me && g) notify(); };
  const onRe = () => render();
  window.addEventListener("sm-modal-closed", onClosed); window.addEventListener("sm-rerender", onRe);
  unsubs.push(() => { window.removeEventListener("sm-modal-closed", onClosed); window.removeEventListener("sm-rerender", onRe); });
  let wake = null; const askWake = async () => { try { if ("wakeLock" in navigator && !document.hidden) wake = await navigator.wakeLock.request("screen"); } catch (e) {} };
  askWake(); const onVis = () => { if (!document.hidden) askWake(); }; document.addEventListener("visibilitychange", onVis);
  unsubs.push(() => { document.removeEventListener("visibilitychange", onVis); try { wake && wake.release(); } catch (e) {} });
}

if (myPlayer()) go(mainView); else go(home);
