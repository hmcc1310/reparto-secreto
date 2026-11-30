// ===================== SECRET MISSIONS V4 — motor del Game Master =====================
// Todo lo que escribe el documento de la partida corre aquí, en el celular del Game Master.

// ---------- selección de misiones ----------
function pickIndividual(g, exclude = []) {
  const used = new Set([...(g.used || []), ...exclude]);
  const pool = allMissions(g).filter(m => m.type === "ind" && !used.has(m.id) && autoEligible(g, m));
  if (!pool.length) return null;
  const w = cfg(g, "catWeights"), cats = [...new Set(pool.map(m => m.catId || 0))];
  const cat = weightedPick(cats, c => w[c] != null ? w[c] : 15); // primero la categoría (pesos normalizados entre las disponibles)
  const inCat = pool.filter(m => (m.catId || 0) === cat);
  return inCat[rand(inCat.length)];
}
function pickMissions(g, type, n, exclude = [], filter = () => true) {
  const used = new Set([...(g.used || []), ...exclude]);
  return shuffle(allMissions(g).filter(m => m.type === type && !used.has(m.id) && filter(m))).slice(0, n);
}
const releaseMission = (g, mid) => (g.used || []).filter(x => x !== mid);
const indInstance = (m, extra = {}) => { const o = { mid: m.id, at: Date.now(), ...extra }; if (m.trk && m.trk.deadline) o.endsAt = Date.now() + m.trk.deadline * 1000; return o; };

// ---------- cooperativas: invitación privada, aceptación unánime y roles ----------
async function startCoop(code, g, players, mid, memberIds, opts = {}) {
  const free = players.filter(p => !activeCoop(g, p.id) && !p.out);
  let m = mid ? mById(g, mid) : null;
  const want = memberIds && memberIds.length ? memberIds.length : null;
  if (!m) {
    const used = new Set(g.used || []);
    const ok = x => x.type === "coop" && !used.has(x.id) && phaseOk(g, x) && !(x.prereq && x.prereq.length);
    let size = want;
    if (!size) { const sizes = [2, 3].filter(s => free.length >= s && allMissions(g).some(x => ok(x) && x.size === s)); if (!sizes.length) return "No hay cooperativas disponibles o faltan jugadores libres."; const w = cfg(g, "coopWeights"); size = weightedPick(sizes, s => w[s] || 0); }
    const pool = allMissions(g).filter(x => ok(x) && x.size === size);
    if (!pool.length) return "No hay cooperativas disponibles de ese tamaño.";
    m = pool[rand(pool.length)];
  }
  let members = memberIds && memberIds.length ? memberIds : null;
  if (!members) {
    const teamKey = ids => ids.slice().sort().join("|"); // Firestore no admite listas dentro de listas: los equipos se guardan como texto
    const last = (g.lastTeams || []).slice(-3).map(t => Array.isArray(t) ? teamKey(t) : t);
    const cand = shuffle(free).sort((a, b) => (a.coopCount || 0) - (b.coopCount || 0));
    members = cand.slice(0, m.size).map(p => p.id);
    // evitar repetir el mismo equipo reciente si hay alternativa
    if (last.includes(teamKey(members)) && cand.length > m.size) members = [cand[0], ...cand.slice(m.size, m.size + 1), ...cand.slice(1, m.size - 1)].slice(0, m.size).map(p => p.id);
  }
  if (members.length < m.size) return `Esta cooperativa necesita ${m.size} jugadores libres.`;
  if (members.some(id => activeCoop(g, id))) return "Alguno de esos jugadores ya está en una cooperativa.";
  const order = shuffle(members), roleOf = {};
  if (m.roleSel !== "eleccion_unica_o_gm") order.forEach((id, i) => roleOf[id] = i); // simétricas: sin elección
  const coop = { cid: rid(8), mid: m.id, members: order, roleOf, accepted: {}, at: Date.now(), inviteUntil: Date.now() + cfg(g, "inviteMins") * 60000, state: "invite", contract: opts.contract || null, by: opts.by || null, cost: opts.cost || 0 };
  if (opts.autoAccept) coop.accepted[opts.autoAccept] = true;
  await api.updateGame(GID(code), { coops: [...(g.coops || []), coop], used: [...new Set([...(g.used || []), m.id])], lastCoopAt: Date.now(), lastTeams: [...(g.lastTeams || []).filter(t => typeof t === "string"), order.slice().sort().join("|")].slice(-6) });
  return "";
}
function processCoops(code, g, players) {
  const now = Date.now();
  (g.coops || []).filter(c => c.state === "invite").forEach(c => {
    const m = mById(g, c.mid); let accepted = { ...(c.accepted || {}) }, roleOf = { ...(c.roleOf || {}) }, rejectedBy = null, changed = false;
    const resp = c.members.flatMap(id => ((players.find(p => p.id === id) || {}).coopResp || []).filter(r => r.cid === c.cid).map(r => ({ ...r, pid: id }))).sort((a, b) => a.at - b.at);
    resp.forEach(r => {
      if (r.accept === false) rejectedBy = r.pid;
      if (r.accept === true && !accepted[r.pid]) { accepted[r.pid] = true; changed = true; }
      if (r.role != null && m.roleSel === "eleccion_unica_o_gm" && !Object.entries(roleOf).some(([pid, ro]) => ro === r.role && pid !== r.pid) && roleOf[r.pid] !== r.role) { roleOf[r.pid] = r.role; changed = true; }
    });
    const pts = {}, notify = (id, txt) => { const p = players.find(x => x.id === id); if (p) pts[id] = { notes: [...(p.notes || []), { id: rid(6), txt }] }; };
    const refundContract = () => { if (!c.contract || !c.by) return; const b = players.find(x => x.id === c.by); if (!b) return;
      pts[b.id] = { ...(pts[b.id] || {}), credits: (b.credits || 0) + (c.cost || 0), tx: [...(b.tx || []), { id: rid(8), at: now, what: "Contrato no aceptado: devolución", cr: c.cost || 0 }], notes: [...((pts[b.id] || {}).notes || b.notes || []), { id: rid(6), txt: "Tu Contrato secreto no se aceptó: te devolvimos los créditos." }] }; };
    if (rejectedBy) return once(`coopRej|${c.cid}`, () => { c.members.filter(id => id !== rejectedBy).forEach(id => notify(id, "Una invitación a cooperativa fue rechazada. No pasa nada: tu misión individual sigue.")); refundContract(); return api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "rechazada" }), used: releaseMission(g, c.mid) }, pts); });
    if (now > c.inviteUntil) return once(`coopTo|${c.cid}`, () => { refundContract(); return api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "sin respuesta" }), used: releaseMission(g, c.mid) }, pts); });
    const allIn = c.members.every(id => accepted[id]) && c.members.every(id => roleOf[id] != null);
    if (allIn) return once(`coopGo|${c.cid}`, () => { const pc = {}; c.members.forEach(id => { const p = players.find(x => x.id === id); if (p) pc[id] = { coopCount: (p.coopCount || 0) + 1 }; });
      return api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "active", accepted, roleOf, startAt: Date.now(), endsAt: Date.now() + (m.mins || 15) * 60000 }) }, pc); });
    if (changed) once(`coopUpd|${c.cid}|${JSON.stringify(accepted)}|${JSON.stringify(roleOf)}`, () => api.updateGame(GID(code), { coops: setCoop(g, c.cid, { accepted, roleOf }) }));
  });
}

// ---------- reglas, títulos y actividades ----------
async function activateRule(code, g, players, opts) {
  const max = cfg(g, "rules.max"), act = activeRules(g); let rules = (g.rules || []).slice(), replaced = null;
  if (act.length >= max) {
    const ov = cfg(g, "rules.overflow");
    if (ov !== "oldest") return { err: ov === "wait" ? "Ya hay el máximo de reglas activas: espera a que expire una." : "Ya hay el máximo de reglas activas: el Game Master debe autorizar." };
    const victim = act.filter(r => r.origin !== "compra").sort((a, b) => a.at - b.at)[0];
    if (!victim) return { err: "Todas las reglas activas fueron compradas; no se sustituyen sin aviso." };
    rules = setIn(rules, "rid", victim.rid, { state: "sustituida", endedAt: Date.now() }); replaced = victim;
  }
  let text = opts.text, bankId = opts.bankId || null;
  if (!text) {
    const activeBank = new Set(act.map(r => r.bankId));
    const pool = RULE_BANK.concat(g.customRules || []).filter(r => !activeBank.has(r.id) && !((g.ruleOff || []).includes(r.id)) && (!opts.exclude || r.id !== opts.exclude));
    if (!pool.length) return { err: "No quedan reglas disponibles." };
    const pick = opts.bankPick ? pool.find(r => r.id === opts.bankPick) || pool[rand(pool.length)] : pool[rand(pool.length)];
    text = pick.text; bankId = pick.id;
  }
  const num = (g.ruleSeq || 0) + 1, mins = opts.mins || cfg(g, "rules.mins");
  const r = { rid: rid(8), num, bankId, text, at: Date.now(), until: Date.now() + mins * 60000, grace: cfg(g, "rules.grace"), penalty: opts.penalty || cfg(g, "rules.penalty"), vis: opts.vis || cfg(g, "rules.vis"), origin: opts.origin || "gm", creator: opts.creator || null, state: "active" };
  await api.updateGame(GID(code), { rules: [...rules, r], ruleSeq: num, lastRuleAt: Date.now() });
  return { rule: r, replaced };
}
const endRule = (code, g, rid_, state = "cancelada") => api.updateGame(GID(code), { rules: setIn(g.rules, "rid", rid_, { state, endedAt: Date.now() }) });
async function activateMaster(code, g, players, opts) {
  const act = activeMasters(g);
  if (act.length >= cfg(g, "master.max") && !opts.force) return { err: "No hay plazas de títulos disponibles." };
  const elig = players.filter(p => !p.out && act.filter(x => x.holder === p.id).length < cfg(g, "master.perPlayer"));
  let holder = opts.holder;
  if (!holder) { if (!elig.length) return { err: "Nadie puede recibir un título ahora." }; const got = id => ((g.masters || []).filter(x => x.holder === id)).length; holder = shuffle(elig).sort((a, b) => got(a.id) - got(b.id))[0].id; }
  if (!opts.force && !elig.some(p => p.id === holder)) return { err: "Ese jugador ya tiene el máximo de títulos." };
  const activeCards = new Set(act.map(x => x.card));
  const bank = MASTERS.concat(g.customMasters || []).filter(c => !(g.masterOff || []).includes(c.id) && (!c.needsRules || modOn(g, "rules")) && !activeCards.has(c.id));
  const card = opts.card ? MASTERS.concat(g.customMasters || []).find(c => c.id === opts.card) : bank[rand(bank.length)];
  if (!card) return { err: "No hay títulos disponibles." };
  const x = { xid: rid(8), card: card.id, name: card.name, instr: card.instr, holder, params: opts.params || "", at: Date.now(), until: Date.now() + (opts.mins || cfg(g, "master.mins")) * 60000, grace: cfg(g, "master.grace"), penalty: card.penalty || 25, vis: cfg(g, "master.vis"), origin: opts.origin || "gm", state: "active" };
  await api.updateGame(GID(code), { masters: [...(g.masters || []), x], lastMasterAt: Date.now(), masterProps: (g.masterProps || []).filter(p => p.pid !== opts.propId) });
  return { master: x };
}
const endMaster = (code, g, xid, state = "terminado") => api.updateGame(GID(code), { masters: setIn(g.masters, "xid", xid, { state, endedAt: Date.now() }) });

// ---------- pausa global y módulos ----------
function shiftTimers(g, players, d) {
  const gp = {
    coops: (g.coops || []).map(c => c.state === "active" ? { ...c, endsAt: c.endsAt + d } : c.state === "invite" ? { ...c, inviteUntil: c.inviteUntil + d } : c),
    rules: (g.rules || []).map(r => r.state === "active" ? { ...r, until: r.until + d, at: r.at + d } : r),
    masters: (g.masters || []).map(x => x.state === "active" ? { ...x, until: x.until + d, at: x.at + d } : x),
    events: (g.events || []).map(e => e.until && e.until > Date.now() - d ? { ...e, until: e.until + d } : e),
    lastCoopAt: (g.lastCoopAt || 0) + d, lastSpecAt: (g.lastSpecAt || 0) + d, lastRuleAt: (g.lastRuleAt || 0) + d, lastMasterAt: (g.lastMasterAt || 0) + d };
  const pt = {}; players.forEach(p => { const o = {}; if (p.special) o.special = { ...p.special, endsAt: p.special.endsAt + d }; if (p.mission && p.mission.endsAt) o.mission = { ...p.mission, endsAt: p.mission.endsAt + d }; if (Object.keys(o).length) pt[p.id] = o; });
  return { gp, pt };
}
async function setGlobalPause(code, g, players, on) {
  if (on) return api.updateGame(GID(code), { gpause: { on: true, at: Date.now(), total: (g.gpause && g.gpause.total) || 0 } });
  const d = Date.now() - ((g.gpause && g.gpause.at) || Date.now()), { gp, pt } = shiftTimers(g, players, d);
  // al reanudar se vuelven a anunciar las reglas con gracia
  gp.rules = gp.rules.map(r => r.state === "active" ? { ...r, at: Date.now() } : r);
  await api.batch(GID(code), { ...gp, gpause: { on: false, at: 0, total: ((g.gpause && g.gpause.total) || 0) + d } }, pt);
}
// estado: "on" | "paused" | "off". Al reanudar una pausa, los relojes del módulo se recorren; al reactivar uno apagado se puede reanudar o descartar.
async function setModuleState(code, g, players, k, state, resume = true) {
  const was = !modOn(g, k) ? "off" : modPaused(g, k) ? "paused" : "on";
  if (was === state) return;
  const modPause = { ...(g.modPause || {}) };
  if (state === "paused") { modPause[k] = true; const modOff = { ...(g.modOff || {}) }; if (!modOff[k]) modOff[k] = Date.now(); return api.updateGame(GID(code), { mods: { ...MOD_DEFAULT, ...(g.mods || {}), [k]: true }, modPause, modOff }); }
  delete modPause[k];
  await api.updateGame(GID(code), { modPause });
  return setModule(code, { ...g, modPause }, players, k, state === "on", was === "paused" ? true : resume, was === "paused");
}
async function setModule(code, g, players, k, on, resume = true, fromPause = false) {
  const mods = { ...MOD_DEFAULT, ...(g.mods || {}), [k]: on }, modOff = { ...(g.modOff || {}) }, gp = { mods };
  if (!on) { if (!modOff[k]) modOff[k] = Date.now(); }
  else if (modOff[k]) {
    const d = Date.now() - modOff[k]; delete modOff[k];
    if (k === "rules") gp.rules = (g.rules || []).map(r => r.state === "active" ? (resume ? { ...r, until: r.until + d, at: Date.now() } : { ...r, state: "descartada" }) : r);
    if (k === "master") gp.masters = (g.masters || []).map(x => x.state === "active" ? (resume ? { ...x, until: x.until + d, at: Date.now() } : { ...x, state: "descartado" }) : x);
    if (k === "rules") gp.lastRuleAt = Date.now(); if (k === "master") gp.lastMasterAt = Date.now();
  }
  gp.modOff = modOff;
  await api.updateGame(GID(code), gp);
}

// ---------- fin de partida ----------
const gameClock = g => g.startedAt ? (frozenNow(g) - g.startedAt - ((g.gpause && g.gpause.total) || 0)) : 0;
function endStatus(g, players) {
  const e = { ...DEFAULT_CFG.end, ...((g.cfg || {}).end || {}) };
  const timeMet = e.timeOn && gameClock(g) >= e.minutes * 60000;
  const ptsMet = e.ptsOn && (g.milestone || players.some(p => totalPts(p) >= e.target));
  let met = false;
  if (g.endExtendUntil && gameClock(g) < g.endExtendUntil) return { e, timeMet, ptsMet, met: false };
  if (e.timeOn && e.ptsOn) met = e.op === "and" ? (timeMet && ptsMet) : (timeMet || ptsMet); else if (e.timeOn) met = timeMet; else if (e.ptsOn) met = ptsMet;
  return { e, timeMet, ptsMet, met };
}
const pendingAll = players => players.reduce((n, p) => n + pendingReqs(p).filter(r => ["claim", "acc", "report", "rulemaker", "freeskip", "ruleview"].includes(r.t)).length, 0);

// ---------- director ----------
function director(code, g, players) {
  if (!g) return;
  if (isClosing(g)) { if (!pendingAll(players)) once("closeDone", () => api.updateGame(GID(code), { status: "done", endedAt: Date.now() })); return; }
  if (g.status !== "play" || gPaused(g)) return;
  const now = Date.now(), active = players.filter(p => !p.out);
  // Fin de partida
  const es = endStatus(g, players);
  if (es.e.ptsOn && !g.milestone && es.ptsMet) once("milestone", () => api.updateGame(GID(code), { milestone: true }));
  if (es.met && !g.endTriggered) once("endTrig", () => api.updateGame(GID(code), es.e.policy === "immediate" ? { endTriggered: now, status: "done", endedAt: now, endNote: "Cierre inmediato: las solicitudes pendientes no puntuaron." } : es.e.policy === "review" ? { endTriggered: now, status: "closing" } : { endTriggered: now }));
  if (modLive(g, "secret")) {
    // 1. Misión individual (y menú secreto / misión extra)
    if (g.autoAssign && !g.paused) {
      const exclude = [];
      active.filter(p => !p.mission && !p.menuOpts).forEach(p => {
        const menu = invItem(p, "menu", "active");
        const picks = []; for (let i = 0; i < (menu ? 3 : 1); i++) { const m = pickIndividual(g, [...exclude, ...picks.map(x => x.id)]); if (m) picks.push(m); }
        if (!picks.length) return; picks.forEach(m => exclude.push(m.id));
        once(`assign|${p.id}|${(p.hist || []).length}|${p.swapsUsed}`, () => api.batch(GID(code), { used: [...new Set([...(g.used || []), ...exclude])] },
          { [p.id]: menu ? { menuOpts: picks.map(m => m.id), gmUsed: [...(p.gmUsed || []), menu.id] } : { mission: indInstance(picks[0]) } }));
      });
      active.filter(p => !p.mission2 && invItem(p, "extra", "active")).forEach(p => {
        const it = invItem(p, "extra", "active"), m = pickIndividual(g, exclude); if (!m) return; exclude.push(m.id);
        once(`extra|${it.id}`, () => api.batch(GID(code), { used: [...new Set([...(g.used || []), ...exclude])] }, { [p.id]: { mission2: indInstance(m), gmUsed: [...(p.gmUsed || []), it.id] } }));
      });
    }
    active.forEach(p => { if (p.menuRelease && p.menuRelease.length) once(`rel|${p.id}|${p.menuRelease.join()}`, () => api.batch(GID(code), { used: (g.used || []).filter(x => !p.menuRelease.includes(x)) }, { [p.id]: { menuRelease: [] } })); });
    // 2. Cooperativas (invitaciones, vencimientos) y especiales/individuales con plazo
    processCoops(code, g, players);
    (g.coops || []).filter(c => c.state === "active" && c.endsAt < now).forEach(c => once(`coopexp|${c.cid}`, () => {
      const pt = {}; c.members.forEach(id => { const p = players.find(x => x.id === id); if (p) pt[id] = { hist: hpush(p, { mid: c.mid, kind: "coop", res: "expirada", pts: 0 }) }; });
      return api.batch(GID(code), { coops: setCoop(g, c.cid, { state: "expirada" }) }, pt);
    }));
    players.filter(p => p.special && p.special.endsAt < now).forEach(p => once(`specexp|${inst(p.special)}`, () => api.updatePlayer(GID(code), p.id, { special: null, hist: hpush(p, { mid: p.special.mid, kind: "spec", res: "expirada", pts: 0 }) })));
    players.filter(p => p.mission && p.mission.endsAt && p.mission.endsAt < now && !pendingReqs(p).some(r => r.t === "claim" && r.k === "ind")).forEach(p => once(`indexp|${inst(p.mission)}`, () => api.updatePlayer(GID(code), p.id, { mission: null, hist: hpush(p, { mid: p.mission.mid, kind: "ind", res: "expirada", pts: 0 }) })));
    // 3. Cooperativa y especial automáticas (oportunidades globales)
    if (g.coopAuto && !g.paused && now - (g.lastCoopAt || g.startedAt || now) > cfg(g, "coopEvery") * 60000) once(`autocoop|${g.lastCoopAt || 0}`, () => startCoop(code, g, active).then(err => { if (err) return api.updateGame(GID(code), { lastCoopAt: Date.now() }); }));
    if (g.specAuto && !g.paused && now - (g.lastSpecAt || g.startedAt || now) > cfg(g, "specEvery") * 60000) once(`autospec|${g.lastSpecAt || 0}`, () => {
      const free = active.filter(p => !p.special); const m = pickMissions(g, "spec", 1, [], x => autoEligible(g, x))[0];
      if (!free.length || !m) return api.updateGame(GID(code), { lastSpecAt: Date.now() });
      const got = p => (p.hist || []).filter(e => e.kind === "spec").length; const p = shuffle(free).sort((a, b) => got(a) - got(b))[0];
      return api.batch(GID(code), { used: [...new Set([...(g.used || []), m.id])], lastSpecAt: Date.now() }, { [p.id]: { special: { mid: m.id, at: Date.now(), endsAt: Date.now() + (m.mins || 15) * 60000 } } });
    });
  }
  // 4. Moose Rules: vencimientos y activación automática
  if (modLive(g, "rules")) {
    activeRules(g).filter(r => r.until < now).forEach(r => once(`ruleexp|${r.rid}`, () => endRule(code, g, r.rid, "expirada")));
    if (cfg(g, "rules.auto") && now - (g.lastRuleAt || g.startedAt || now) > cfg(g, "rules.every") * 60000) once(`autorule|${g.lastRuleAt || 0}`, () => activateRule(code, g, players, { origin: "automática" }).then(r => { if (r.err) return api.updateGame(GID(code), { lastRuleAt: Date.now() }); }));
  }
  // 5. Master Cards
  if (modLive(g, "master")) {
    activeMasters(g).filter(x => x.until < now || (x.card === "M01" && !modOn(g, "rules"))).forEach(x => once(`mexp|${x.xid}`, () => endMaster(code, g, x.xid, x.until < now ? "expirado" : "suspendido")));
    const mode = cfg(g, "master.mode");
    if ((mode === "auto" || mode === "approval") && now - (g.lastMasterAt || g.startedAt || now) > cfg(g, "master.every") * 60000) once(`automaster|${g.lastMasterAt || 0}`, async () => {
      if (activeMasters(g).length >= cfg(g, "master.max")) return api.updateGame(GID(code), { lastMasterAt: Date.now() }); // sin plazas: se omite el turno
      if (mode === "approval") { const cards = MASTERS.concat(g.customMasters || []).filter(c => !(g.masterOff || []).includes(c.id) && (!c.needsRules || modOn(g, "rules")) && !activeMasters(g).some(x => x.card === c.id)); if (!cards.length) return api.updateGame(GID(code), { lastMasterAt: Date.now() }); const card = cards[rand(cards.length)]; const elig = active.filter(p => !activeMasters(g).some(x => x.holder === p.id)); if (!elig.length) return api.updateGame(GID(code), { lastMasterAt: Date.now() }); return api.updateGame(GID(code), { lastMasterAt: Date.now(), masterProps: [...(g.masterProps || []), { pid: rid(6), card: card.id, holder: elig[rand(elig.length)].id, at: Date.now() }] }); }
      const r = await activateMaster(code, g, active, { origin: "automático" }); if (r.err) return api.updateGame(GID(code), { lastMasterAt: Date.now() });
    });
    // Transferencias de título aceptadas
    activeMasters(g).filter(x => x.offer).forEach(x => { const t = players.find(p => p.id === x.offer.to); const resp = t && (t.masterResp || []).find(r => r.xid === x.xid && r.at >= x.offer.at);
      if (resp) once(`mresp|${x.xid}|${x.offer.at}`, () => api.updateGame(GID(code), { masters: setIn(g.masters, "xid", x.xid, resp.accept ? { holder: t.id, offer: null } : { offer: null }) })); });
  }
  // 6. Solicitudes automáticas (poderes, abandonos) y solicitudes que ya no aplican
  players.forEach(p => pendingReqs(p).forEach(r => {
    if (r.t === "power") return once(`pw|${r.id}`, () => processPower(code, g, players, p, r));
    if (r.t === "abandon" && r.k === "coop") return once(`ab|${r.id}`, () => resolveReq(code, g, players, p, r, "ok"));
    if (r.t === "claim") {
      const stale = (r.k === "ind" && inst(p.mission) !== r.inst) || (r.k === "ind2" && inst(p.mission2) !== r.inst) || (r.k === "spec" && inst(p.special) !== r.inst) || (r.k === "coop" && !(g.coops || []).some(c => c.cid === r.cid && c.state === "active"));
      if (stale) once(`stale|${r.id}`, () => api.updatePlayer(GID(code), p.id, { res: { ...(p.res || {}), [r.id]: { ok: false, note: "Ya no aplicaba.", quiet: true } } }));
    }
  }));
}

// ---------- poderes que necesitan al Game Master ----------
async function processPower(code, g, players, p, r) {
  const refund = n => ({ credits: (p.credits || 0) + (n || 0), tx: [...(p.tx || []), { id: rid(8), at: Date.now(), what: "Devolución", cr: n || 0 }] });
  const done = (ok, note, extraP = {}, gp = null, more = {}) => api.batch(GID(code), gp, { [p.id]: { res: { ...(p.res || {}), [r.id]: { ok, note } }, ...extraP }, ...more });
  const fail = note => done(false, note + (r.cost ? " Te devolvimos los créditos." : ""), r.cost ? refund(r.cost) : {});
  switch (r.pw) {
    case "contrato": {
      const partner = players.find(x => x.id === r.partner);
      if (!partner) return done(false, "Ese jugador ya no está. No se cobró nada.");
      if (activeCoop(g, p.id) || activeCoop(g, partner.id)) return; // espera a que se liberen
      const err = await startCoop(code, g, players, null, [p.id, partner.id], { contract: r.id, by: p.id, autoAccept: p.id, cost: r.cost });
      if (err) return;
      const fresh = (await api.listPlayers(GID(code))).find(x => x.id === p.id);
      return api.updatePlayer(GID(code), p.id, { credits: (fresh.credits || 0) - r.cost, res: { ...(fresh.res || {}), [r.id]: { ok: true, note: `Contrato secreto enviado a ${partner.name} (−${r.cost} créditos). Si no acepta, te devolvemos los créditos.` } }, tx: [...(fresh.tx || []), { id: rid(8), at: Date.now(), what: "Contrato secreto (cobrado al asignarse)", cr: -r.cost }] });
    }
    case "interferencia": {
      const recent = (g.interfered || []).slice(-2);
      let pool = players.filter(x => x.id !== p.id && !x.out && x.mission && !pendingReqs(x).some(q => q.t === "claim" && q.k === "ind") && !invItem(x, "doble", "active"));
      if (pool.some(x => !recent.includes(x.id))) pool = pool.filter(x => !recent.includes(x.id));
      if (!pool.length) return fail("No había a quién interferir.");
      const t = pool[rand(pool.length)];
      return done(true, "Interferencia aplicada a un agente al azar.", {}, { interfered: [...(g.interfered || []), t.id] },
        { [t.id]: { mission: null, hist: hpush(t, { mid: t.mission.mid, kind: "ind", res: "interferida", pts: 0 }), notes: [...(t.notes || []), { id: rid(6), txt: "Una Interferencia cambió tu misión individual. No pierdes nada." }] } });
    }
    case "comodin": case "boxspec": {
      if (p.special) return;
      const m = pickMissions(g, "spec", 1, [], x => phaseOk(g, x) && !(x.prereq && x.prereq.length))[0];
      if (!m) return fail("No quedan especiales disponibles.");
      return done(true, "¡Misión especial asignada!", { special: { mid: m.id, at: Date.now(), endsAt: Date.now() + (m.mins || 15) * 60000 } }, { used: [...new Set([...(g.used || []), m.id])] });
    }
    case "tiempocoop": {
      const c = (g.coops || []).find(x => x.cid === r.cid && x.state === "active");
      if (!c) return fail("La cooperativa ya terminó.");
      return done(true, "+5 minutos para la cooperativa.", {}, { coops: setCoop(g, c.cid, { endsAt: c.endsAt + 5 * 60000 }) });
    }
    case "randmaster": case "choosemaster": {
      if (!modOn(g, "master")) return fail("Las Master Cards están desactivadas.");
      const res = await activateMaster(code, g, players, { holder: p.id, card: r.card || null, params: r.params || "", origin: "compra" });
      if (res.err) return fail(res.err);
      const fresh = (await api.listPlayers(GID(code))).find(x => x.id === p.id);
      return api.updatePlayer(GID(code), p.id, { res: { ...(fresh.res || {}), [r.id]: { ok: true, note: `¡Ahora eres ${res.master.name}!` } } });
    }
    case "mext": { const x = activeMasters(g).find(y => y.holder === p.id); if (!x) return fail("No tienes un título activo."); return done(true, "+5 minutos a tu título.", {}, { masters: setIn(g.masters, "xid", x.xid, { until: x.until + 5 * 60000 }) }); }
    case "mtransfer": { const x = activeMasters(g).find(y => y.holder === p.id); const t = players.find(y => y.id === r.to); if (!x || !t) return fail("No se pudo transferir."); return done(true, `Le ofreciste tu título a ${t.name}.`, {}, { masters: setIn(g.masters, "xid", x.xid, { offer: { to: t.id, at: Date.now() } }) }); }
    case "roulette": case "selector": {
      if (!modOn(g, "rules")) return fail("Las Moose Rules están desactivadas.");
      const res = await activateRule(code, g, players, { bankPick: r.bankId || null, origin: "compra", creator: p.id });
      if (res.err) return fail(res.err);
      const fresh = (await api.listPlayers(GID(code))).find(x => x.id === p.id);
      return api.updatePlayer(GID(code), p.id, { res: { ...(fresh.res || {}), [r.id]: { ok: true, note: `Se activó la Regla #${res.rule.num}.` } } });
    }
    case "breaker": { const rr = activeRules(g).find(x => x.rid === r.rule); if (!rr) return fail("Esa regla ya no está activa."); return done(true, `Eliminaste la Regla #${rr.num}.`, {}, { rules: setIn(g.rules, "rid", rr.rid, { state: "eliminada", endedAt: Date.now() }) }); }
    case "swap": {
      const rr = activeRules(g).find(x => x.rid === r.rule); if (!rr) return fail("Esa regla ya no está activa.");
      const g2 = { ...g, rules: setIn(g.rules, "rid", rr.rid, { state: "cambiada", endedAt: Date.now() }) };
      const res = await activateRule(code, g2, players, { origin: "compra", creator: p.id, exclude: rr.bankId });
      if (res.err) { await api.updateGame(GID(code), { rules: g.rules }); return fail(res.err); }
      const fresh = (await api.listPlayers(GID(code))).find(x => x.id === p.id);
      return api.updatePlayer(GID(code), p.id, { res: { ...(fresh.res || {}), [r.id]: { ok: true, note: `La Regla #${rr.num} se cambió por la Regla #${res.rule.num}.` } } });
    }
    case "reminder": { const rr = activeRules(g).find(x => x.rid === r.rule); if (!rr) return fail("Esa regla ya no está activa."); const win = ((rr.vis || {}).window || 15) * 1000; return done(true, `Todos ven la Regla #${rr.num} unos segundos.`, {}, { rules: setIn(g.rules, "rid", rr.rid, { publicUntil: Date.now() + win }) }); }
  }
  return done(false, "Poder desconocido.");
}

// ---------- resolver solicitudes ----------
// decision: "ok" | "no" | acusación: "wrong" | "ambig" | "hit:<slot>" | regla propia: "activate" | "bank" | reporte: "ok"/"no"
async function resolveReq(code, g, players, p, r, decision, extra = {}) {
  const P = id => players.find(x => x.id === id);
  const pt = {}, upd = (id, patch) => pt[id] = { ...(pt[id] || {}), ...patch };
  const cur = id => ({ ...P(id), ...(pt[id] || {}) });
  const addHist = (id, e) => upd(id, { hist: hpush(cur(id), e) });
  const addPts = (id, n) => upd(id, { points: (cur(id).points || 0) + n });
  const addCr = (id, n) => upd(id, { credits: (cur(id).credits || 0) + n });
  const consume = (id, itemId) => upd(id, { gmUsed: [...(cur(id).gmUsed || []), itemId] });
  const note = (id, txt) => upd(id, { notes: [...(cur(id).notes || []), { id: rid(6), txt }] });
  let gp = {};
  const markRes = (ok, n, status, forId = p.id, reqId = r.id) => upd(forId, { res: { ...(cur(forId).res || {}), [reqId]: { ok, note: n || "", status: status || "" } } });
  const claimTime = r.at || Date.now();
  const reward = (id, m, instKey, kind) => {
    let pts = m.pts, cr = missionCr(m), notes = [], bonus = 0;
    const pl = cur(id);
    if (kind === "ind") { const dob = invItem(pl, "doble", "active"); if (dob && dob.inst === instKey) { pts *= 2; consume(id, dob.id); notes.push("Doble o nada ×2"); } }
    if (ptype(g, m.id) === "bonus" && !(g.bonusLost || []).includes(instKey)) bonus = Math.max(bonus, stealthOf(m) || 50);
    if (extra.indirect && m.direct === "bonificacion_indirecta") bonus = Math.max(bonus, 50); // sigilo e indirecto no se suman: máximo 50
    if (bonus) { pts += bonus; notes.push(`bono +${bonus}`); }
    if (evActiveAt(g, "happy", claimTime)) { cr *= 2; notes.push("Happy Hour"); }
    const ul = evActiveAt(g, "ultima", claimTime); if (ul) { pts += ul.amount || 100; notes.push("Última oportunidad"); }
    addPts(id, pts); addCr(id, cr); addHist(id, { mid: m.id, kind, res: "completada", pts, cr, note: notes.join(", ") });
    return { pts, cr };
  };
  const voidLaterAcc = instKey => players.forEach(q => pendingReqs(q).filter(x => x.t === "acc" && x.at > claimTime && (x.snap || []).some(s => s.inst === instKey)).forEach(x => {
    upd(q.id, { accRefund: (cur(q.id).accRefund || 0) + 1 }); markRes(false, "Esa misión ya se había reportado antes de tu acusación. Te devolvimos el intento.", "void", q.id, x.id);
  }));
  const accomplice = (m, team) => { const a = extra.accomplice; if (!a || !m.acc || team.includes(a) || a === g.gmPid) return ""; addPts(a, m.acc.pts); addCr(a, m.acc.cr); addHist(a, { kind: "adj", res: "cómplice", pts: m.acc.pts, cr: m.acc.cr }); note(a, `Sin saberlo ayudaste a completar una misión secreta: +${m.acc.pts} puntos y +${m.acc.cr} créditos.`); return ` Cómplice: ${P(a).name}.`; };
  const coopEnd = (c, state, penal) => { gp.coops = setCoop(g, c.cid, { state }); c.members.forEach(id => { if (!P(id)) return; if (penal && penal[id] != null) { addPts(id, -penal[id]); addHist(id, { mid: c.mid, kind: "coop", res: state, pts: -penal[id] }); } else addHist(id, { mid: c.mid, kind: "coop", res: "cancelada", pts: 0 }); }); };

  if (r.t === "claim") {
    if (decision === "no") markRes(false, "El Game Master la rechazó. Tu misión sigue activa.");
    else if (r.k === "ind" || r.k === "ind2" || r.k === "spec") {
      const slot = r.k === "ind" ? "mission" : r.k === "ind2" ? "mission2" : "special", cm = cur(p.id)[slot];
      if (inst(cm) !== r.inst) markRes(false, "Ya no aplicaba.");
      else { const m = mById(g, cm.mid), k = r.k === "spec" ? "spec" : "ind"; const w = reward(p.id, m, r.inst, k); upd(p.id, { [slot]: null }); voidLaterAcc(r.inst); markRes(true, `+${w.pts} puntos y +${w.cr} créditos.${accomplice(m, [p.id])}`); }
    } else if (r.k === "coop") {
      const c = (g.coops || []).find(x => x.cid === r.cid); const m = c && mById(g, c.mid);
      if (!c || c.state !== "active") markRes(false, "Ya no aplicaba.");
      else { gp.coops = setCoop(g, c.cid, { state: "completada" }); c.members.forEach(id => { if (P(id)) reward(id, m, c.cid, "coop"); }); voidLaterAcc(c.cid); markRes(true, `Cooperativa aprobada para todos.${accomplice(m, c.members)}`); }
    }
  }
  else if (r.t === "freeskip") {
    const slot = r.k === "ind2" ? "mission2" : "mission", cm = cur(p.id)[slot];
    if (decision === "no" || inst(cm) !== r.inst) markRes(false, decision === "no" ? "El Game Master prefiere que sigas con esta misión." : "Ya no aplicaba.");
    else { upd(p.id, { [slot]: null }); addHist(p.id, { mid: cm.mid, kind: "ind", res: "cancelada", pts: 0, note: r.reason || "sin penalización" }); markRes(true, "Cambio sin penalización aprobado."); }
  }
  else if (r.t === "abandon" && r.k === "coop") {
    const c = (g.coops || []).find(x => x.cid === r.cid);
    if (!c || !["active", "invite"].includes(c.state)) markRes(false, "Ya no aplicaba.");
    else if (c.state === "invite") { gp.coops = setCoop(g, c.cid, { state: "rechazada" }); gp.used = releaseMission(g, c.mid); markRes(true, "Rechazaste la invitación (sin penalización)."); }
    else { const ins = invItem(cur(p.id), "seguro"); let pen = PEN_ABANDON; if (ins) { consume(p.id, ins.id); pen = 0; } coopEnd(c, "abandonada", { [p.id]: pen }); markRes(true, pen ? `−${pen} puntos.` : "Tu Seguro de misión evitó la penalización."); }
  }
  else if (r.t === "acc") {
    const T = P(r.target);
    if (decision === "wrong" || decision === "ambig" || !T) { addHist(p.id, { kind: "acc", res: decision === "ambig" ? "acusación ambigua" : "acusación incorrecta", pts: 0, target: r.target, text: r.text }); markRes(false, decision === "ambig" ? "Demasiado ambigua: no cuenta. Gastaste un intento, sin penalización." : "Incorrecta. Gastaste un intento, sin penalización.", "bad"); }
    else {
      const slot = decision.split(":")[1], s = (r.snap || []).find(x => x.slot === slot);
      const already = s && (g.discovered || []).includes(s.inst);
      const stillActive = s && (slot === "coop" ? (g.coops || []).some(c => c.cid === s.inst && c.state === "active") : inst(T[slot === "ind" ? "mission" : slot === "ind2" ? "mission2" : "special"]) === s.inst);
      if (!s || already || !stillActive) {
        addHist(p.id, { kind: "acc", res: "acusación incorrecta", pts: 0, target: r.target, text: r.text, note: already ? "ya había sido descubierta" : "ya no estaba activa" });
        if (!already) upd(p.id, { accRefund: (cur(p.id).accRefund || 0) + 1 });
        markRes(false, already ? "Acertaste, pero alguien la descubrió antes. Gastaste un intento, sin penalización." : "Esa misión ya no estaba activa. Te devolvimos el intento.", "late");
      } else {
        const m = mById(g, s.mid), t = ptype(g, s.mid); gp.discovered = [...(g.discovered || []), s.inst];
        const imm = invItem(T, "inmunidad", "active");
        const immOk = t === "inf" && imm && imm.inst === s.inst && (imm.at || 0) < r.at;
        let accPts = 50, msgT = "";
        if (t === "inf" && !immOk) {
          accPts = m.accRew || 100;
          const dob = invItem(T, "doble", "active"); const doblePen = slot === "ind" && dob && dob.inst === s.inst;
          const pen = doblePen ? 100 : 50; if (doblePen) consume(T.id, dob.id);
          if (slot === "coop") { const c = (g.coops || []).find(x => x.cid === s.inst); coopEnd(c, "descubierta", { [T.id]: pen }); msgT = `Descubrieron tu misión cooperativa «${m.name}»: se canceló y pierdes ${pen} puntos.`; c.members.filter(id => id !== T.id).forEach(id => note(id, `Descubrieron tu misión cooperativa «${m.name}»: se canceló, pero tú no pierdes puntos.`)); }
          else { const field = slot === "ind" ? "mission" : slot === "ind2" ? "mission2" : "special"; addPts(T.id, -pen); addHist(T.id, { mid: s.mid, kind: slot === "spec" ? "spec" : "ind", res: "descubierta", pts: -pen }); upd(T.id, { [field]: null }); msgT = `Descubrieron tu misión «${m.name}»: se canceló y pierdes ${pen} puntos.`; }
        } else if (immOk) { consume(T.id, imm.id); msgT = "Tu Inmunidad te protegió de una acusación correcta. Sigues con tu misión."; }
        else if (t === "bonus") { gp.bonusLost = [...(g.bonusLost || []), s.inst]; msgT = `Descubrieron tu misión «${m.name}». Puedes seguir, pero se pierde el bono de sigilo.`; if (slot === "coop") { const c = (g.coops || []).find(x => x.cid === s.inst); c.members.filter(id => id !== T.id).forEach(id => note(id, msgT)); } }
        if (msgT) note(T.id, msgT);
        const accCr = Math.round(accPts / 10); addPts(p.id, accPts); addCr(p.id, accCr);
        addHist(p.id, { kind: "acc", res: "acusación correcta", pts: accPts, cr: accCr, target: r.target, text: r.text });
        markRes(true, `¡Acertaste! +${accPts} puntos y +${accCr} créditos.`, "ok");
      }
    }
  }
  else if (r.t === "report") {
    const ref = (g.rules || []).find(x => x.rid === r.ref) || (g.masters || []).find(x => x.xid === r.ref);
    const dupes = players.flatMap(q => pendingReqs(q).filter(x => x.t === "report" && x.id !== r.id && x.target === r.target && x.ref === r.ref && Math.abs(x.at - r.at) < 120000).map(x => ({ q, x })));
    if (decision === "no" || !ref) markRes(false, "El Game Master no aplicó sanción.");
    else {
      const T = P(r.target), shield = invItem(T, "shield"); const pen = extra.penalty != null ? extra.penalty : (ref.penalty || cfg(g, "report.penalty"));
      if (inGrace(ref, r.at)) markRes(false, "Ocurrió durante el período de gracia: sin sanción.");
      else if (shield) { consume(T.id, shield.id); note(T.id, "Tu Rule Shield te salvó de una sanción pública."); markRes(true, "Sanción evitada por Rule Shield."); }
      else { addPts(T.id, -pen); addHist(T.id, { kind: "pub", res: "infracción", pts: -pen, note: ref.num ? `Regla #${ref.num}` : ref.name }); note(T.id, `Recibiste una sanción pública (${ref.num ? `Regla #${ref.num}` : ref.name}): −${pen} puntos.`); markRes(true, `Sanción aplicada: −${pen}.`); }
    }
    dupes.forEach(({ q, x }) => markRes(false, "Se fusionó con otro reporte del mismo hecho.", "merged", q.id, x.id));
  }
  else if (r.t === "rulemaker") {
    if (decision === "no") { addCr(p.id, r.cost || 0); markRes(false, `El Game Master rechazó tu regla. Te devolvimos ${r.cost || 0} créditos.`); }
    else {
      const text = (extra.text || r.text).trim();
      if (decision === "bank") { gp.customRules = [...(g.customRules || []), { id: "U" + rid(4).toUpperCase(), text }]; markRes(true, "Tu regla se guardó en el banco."); }
      else { await api.batch(GID(code), null, pt); const res = await activateRule(code, g, players, { text, mins: r.mins, penalty: r.penalty, origin: "compra", creator: p.id }); const fresh = (await api.listPlayers(GID(code))).find(x => x.id === p.id);
        if (res.err) return api.updatePlayer(GID(code), p.id, { credits: (fresh.credits || 0) + (r.cost || 0), res: { ...(fresh.res || {}), [r.id]: { ok: false, note: res.err + " Te devolvimos los créditos." } } });
        return api.updatePlayer(GID(code), p.id, { res: { ...(fresh.res || {}), [r.id]: { ok: true, note: `¡Tu regla está activa como Regla #${res.rule.num}!` } } }); }
    }
  }
  else if (r.t === "ruleview") {
    const rr = activeRules(g).find(x => x.rid === r.rule);
    if (decision === "no" || !rr) markRes(false, "El Game Master no autorizó la consulta.");
    else { upd(p.id, { ruleGrant: { ...(cur(p.id).ruleGrant || {}), [rr.rid]: Date.now() + ((rr.vis || {}).window || 15) * 1000 } }); markRes(true, `Puedes ver la Regla #${rr.num} unos segundos.`); }
  }
  await api.batch(GID(code), Object.keys(gp).length ? gp : null, pt);
}

// ---------- eventos ----------
async function fireEvent(code, g, players, k, opts = {}) {
  const e = EVENTS[k], id = rid(6), now = Date.now(), mins = opts.mins != null ? opts.mins : e.mins;
  const ev = { id, type: k, at: now, until: mins ? now + mins * 60000 : 0 };
  if (k === "ultima") ev.amount = opts.amount || 100;
  const pt = {};
  if (k === "amnistia") players.forEach(p => pt[p.id] = { swapsBonus: (p.swapsBonus || 0) + 1 });
  if (k === "lluvia") players.forEach(p => pt[p.id] = { credits: (p.credits || 0) + 30, tx: [...(p.tx || []), { id: rid(8), at: now, what: "Lluvia de créditos", cr: 30 }] });
  await api.batch(GID(code), { events: [...(g.events || []), ev] }, pt);
  const g2 = { ...g, events: [...(g.events || []), ev] };
  if (k === "conjunta") { const err = await startCoop(code, g2, players.filter(p => !p.out)); if (err) return err; }
  if (k === "regla") { const r = await activateRule(code, g2, players, { origin: "evento" }); if (r.err) return r.err; }
  return "";
}

// ---------- Activity Cards ----------
async function startActivity(code, g, players, opts) {
  const card = opts.custom || ACTIVITIES.concat(g.customActs || []).find(a => a.id === opts.id);
  const a = { aid: rid(8), card: card.id || null, name: card.name, instr: card.instr, parts: opts.parts, reward: opts.reward, penalty: opts.penalty, at: Date.now(), state: "active", pauseClocks: !!opts.pauseClocks };
  await api.updateGame(GID(code), { activity: a });
  if (a.pauseClocks && !gPaused(g)) await setGlobalPause(code, { ...g, activity: a }, players, true);
}
async function finishActivity(code, g, players, winners, losers, cancel) {
  const a = g.activity, pt = {};
  if (!cancel) {
    winners.forEach(id => { const p = players.find(x => x.id === id); if (p && a.reward) pt[id] = { points: (p.points || 0) + a.reward, hist: hpush(p, { kind: "act", res: "actividad ganada", pts: a.reward, note: a.name }) }; });
    losers.forEach(id => { const p = players.find(x => x.id === id); if (p && a.penalty) pt[id] = { points: (p.points || 0) - a.penalty, hist: hpush(p, { kind: "act", res: "actividad perdida", pts: -a.penalty, note: a.name }) }; });
  }
  await api.batch(GID(code), { activity: null, actLog: [...(g.actLog || []), { ...a, state: cancel ? "cancelada" : "terminada", winners, losers, endedAt: Date.now() }] }, pt);
  if (a.pauseClocks && gPaused(g)) { const fresh = await api.getGame(GID(code)); await setGlobalPause(code, fresh, players, false); }
}

// ---------- piloto automático de bots (simulador) ----------
// Corre en el celular del Game Master. Cada 5 s, cada bot puede hacer una acción al azar como lo haría un jugador.
const BOT_PACE = { lento: 0.04, normal: 0.1, rapido: 0.25 };
const BOT_CHAT = ["¿Listos?", "Yo empiezo", "¡Casi lo logramos!", "Disimula 😅", "Ahora te toca", "¡Bien!"];
const BOT_GUESS = ["quiere que alguien diga una palabra", "intenta que alguien se ría", "quiere que alguien le pregunte algo", "está tratando de que alguien cante", "quiere que alguien haga un gesto"];
let botLast = 0;
function botPilot(code, g, players) {
  if (!g || !g.botAuto || !canAct(g) || Date.now() - botLast < 5000) return;
  botLast = Date.now();
  const p = BOT_PACE[g.botPace || "normal"] || 0.1, now = Date.now(), live = players.filter(x => !x.out);
  players.filter(b => b.bot && !b.out).forEach(b => {
    const up = patch => once(`bot|${b.id}`, () => api.updatePlayer(GID(code), b.id, patch));
    const req = (r, extra = {}) => up({ ...extra, reqs: [...(b.reqs || []), { id: rid(8), at: now, ...r }] });
    const pend = (t, k) => pendingReqs(b).some(r => r.t === t && (k == null || r.k === k));
    const crSelf = b.crSelf == null ? START_CREDITS : b.crSelf;
    // respuestas que no deben esperar: invitaciones y ofertas de título
    const inv = (g.coops || []).find(c => c.state === "invite" && c.members.includes(b.id));
    if (inv) {
      const m = mById(g, inv.mid), choose = m.roleSel === "eleccion_unica_o_gm", resp = (b.coopResp || []).filter(r => r.cid === inv.cid);
      const needs = !resp.some(r => r.accept === false) && (!(inv.accepted || {})[b.id] || (choose && (inv.roleOf || {})[b.id] == null));
      if (needs && now - Math.max(0, ...resp.map(r => r.at)) > 4000) { // espera a que el director procese la respuesta anterior
        const free = (m.roles || []).map((_, i) => i).filter(i => !Object.values(inv.roleOf || {}).includes(i));
        if (!resp.length && rand(100) < 12) return up({ coopResp: [...(b.coopResp || []), { cid: inv.cid, accept: false, at: now }] });
        return up({ coopResp: [...(b.coopResp || []), { cid: inv.cid, accept: true, role: choose && free.length ? free[rand(free.length)] : null, at: now }] });
      }
    }
    const offer = activeMasters(g).find(x => x.offer && x.offer.to === b.id && !(b.masterResp || []).some(r => r.xid === x.xid && r.at >= x.offer.at));
    if (offer) return up({ masterResp: [...(b.masterResp || []), { xid: offer.xid, accept: rand(100) < 70, at: now }] });
    if (rand(1000) >= p * 1000) return;
    const coop = (g.coops || []).find(c => c.state === "active" && c.members.includes(b.id));
    const acts = [];
    if (modOn(g, "secret")) {
      if (b.mission && !pend("claim", "ind") && !pend("freeskip")) acts.push([6, () => req({ t: "claim", k: "ind", mid: b.mission.mid, inst: inst(b.mission) })]);
      if (b.mission && freeSwaps(b) > 0 && !pend("claim", "ind")) acts.push([1, () => up({ mission: null, swapsUsed: (b.swapsUsed || 0) + 1, hist: hpush(b, { mid: b.mission.mid, kind: "ind", res: "cambiada", pts: 0 }) })]);
      if (b.mission && !pend("freeskip") && !pend("claim", "ind")) acts.push([0.5, () => req({ t: "freeskip", k: "ind", mid: b.mission.mid, inst: inst(b.mission), reason: "Falta de material" })]);
      const trk = b.mission && (mById(g, b.mission.mid) || {}).trk; if (trk && trk.target) { const k = inst(b.mission), cur = (b.prog || {})[k] || { n: 0, log: [] }; acts.push([3, () => up({ prog: { ...(b.prog || {}), [k]: { ...cur, n: (cur.n || 0) + 1, log: [...(cur.log || []), { d: 1, at: now }].slice(-40) } } })]); }
      if (coop && !players.some(x => coop.members.includes(x.id) && pendingReqs(x).some(r => r.t === "claim" && r.cid === coop.cid))) acts.push([3, () => req({ t: "claim", k: "coop", cid: coop.cid })]);
      if (coop) acts.push([2, () => up({ chat: [...(b.chat || []), { id: rid(6), cid: coop.cid, txt: BOT_CHAT[rand(BOT_CHAT.length)], at: now }].slice(-60) })]);
      if (b.special && !pend("claim", "spec")) acts.push([4, () => req({ t: "claim", k: "spec", mid: b.special.mid, inst: inst(b.special) })]);
    }
    if (modOn(g, "acc") && accLeft(b) > 0 && !evNow(g, "tregua")) {
      const targets = live.filter(x => x.id !== b.id && (x.mission || x.special));
      if (targets.length) acts.push([2, () => { const T = targets[rand(targets.length)], tc = (g.coops || []).find(c => c.state === "active" && c.members.includes(T.id) && !c.members.includes(b.id)), snap = [];
        if (T.mission) snap.push({ slot: "ind", mid: T.mission.mid, inst: inst(T.mission) }); if (T.mission2) snap.push({ slot: "ind2", mid: T.mission2.mid, inst: inst(T.mission2) });
        if (tc) snap.push({ slot: "coop", mid: tc.mid, inst: tc.cid }); if (T.special) snap.push({ slot: "spec", mid: T.special.mid, inst: inst(T.special) });
        const right = rand(100) < 40 && snap.length ? mById(g, snap[0].mid) : null; // a veces adivina de verdad
        return up({ accUsed: (b.accUsed || 0) + 1, reqs: [...(b.reqs || []), { id: rid(8), at: now, t: "acc", target: T.id, text: right ? right.obj.slice(0, 120) : BOT_GUESS[rand(BOT_GUESS.length)], why: "Se comporta raro (bot)", snap }] }); }]);
    }
    if (modLive(g, "shop")) {
      const cheap = POWERS.filter(pw => ["segunda", "seguro", "shield", "menu"].includes(pw.id) && shopAvail(g, pw) && totalCr(b) >= priceNow(g, pw.id));
      if (cheap.length) acts.push([1, () => { const pw = cheap[rand(cheap.length)], price = priceNow(g, pw.id);
        return up({ crSelf: crSelf - price, tx: [...(b.tx || []), { id: rid(8), at: now, type: "buy", pw: pw.id, what: `Compra: ${pw.name}`, cr: -price }], inv: [...(b.inv || []), { id: rid(8), pw: pw.id, state: pw.id === "menu" ? "active" : "owned", at: now }] }); }]);
    }
    if (modLive(g, "rules")) {
      activeRules(g).forEach(r => { const v = ruleVis(g, b, r, false, now); if (v.canConsult) acts.push([1, () => up({ ruleViews: { ...(b.ruleViews || {}), [r.rid]: now } })]); });
      const rr = activeRules(g).filter(r => !inGrace(r, now)), last = Math.max(0, ...(b.reqs || []).filter(r => r.t === "report").map(r => r.at));
      if (rr.length && now - last > Math.max(60, cfg(g, "report.cooldown")) * 1000) acts.push([0.7, () => { const r = rr[rand(rr.length)], others = live.filter(x => x.id !== b.id), T = others[rand(others.length)]; if (!T) return; return req({ t: "report", kind: "rule", ref: r.rid, target: T.id, text: "Lo vi romper la regla (bot)" }); }]);
    }
    if (!acts.length) return;
    const pick = weightedPick(acts, a => a[0]); pick[1]();
  });
}

// ---------- quitar a un jugador (entradas repetidas, alguien que se fue) ----------
// Cancela sin castigo lo que tenía en común con otros: cooperativas, invitaciones, títulos y su lugar en la actividad.
async function removeAgent(code, g, players, pid) {
  const now = Date.now(), gp = {}, pt = {};
  const mine = (g.coops || []).filter(c => (c.state === "active" || c.state === "invite") && c.members.includes(pid));
  if (mine.length) {
    gp.coops = (g.coops || []).map(c => mine.includes(c) ? { ...c, state: "cancelada" } : c);
    gp.used = (g.used || []).filter(m => !mine.some(c => c.state === "invite" && c.mid === m));
    mine.forEach(c => c.members.filter(id => id !== pid).forEach(id => { const q = players.find(x => x.id === id); if (!q) return;
      pt[id] = { notes: [...((pt[id] || {}).notes || q.notes || []), { id: rid(6), txt: "Un compañero salió de la partida: tu cooperativa se canceló sin castigo." }], ...(c.state === "active" ? { hist: hpush(q, { mid: c.mid, kind: "coop", res: "cancelada", pts: 0 }) } : {}) }; }));
  }
  if (activeMasters(g).some(x => x.holder === pid || (x.offer && x.offer.to === pid))) gp.masters = (g.masters || []).map(x => x.state === "active" && x.holder === pid ? { ...x, state: "terminado", endedAt: now } : x.offer && x.offer.to === pid ? { ...x, offer: null } : x);
  if (g.activity && g.activity.parts.includes(pid)) gp.activity = { ...g.activity, parts: g.activity.parts.filter(id => id !== pid) };
  if ((g.masterProps || []).some(x => x.holder === pid)) gp.masterProps = g.masterProps.filter(x => x.holder !== pid);
  if (Object.keys(gp).length || Object.keys(pt).length) await api.batch(GID(code), Object.keys(gp).length ? gp : null, pt);
  await api.removePlayer(GID(code), pid);
}
