const crypto = require("crypto");
const path = require("path");

module.exports = function registerAdmin(app, eventRewards, eventReports, options = {}) {
  const refreshCatalog = options.refreshCatalog;
  const getCatalogStatus = options.getCatalogStatus;
  const getCatalogItems = options.getCatalogItems;
  const reports = eventReports;
  const tasks = [];
  const managedGames = [];
  const managedCodes = [
    { id:"island-wonderland", game:"Island of Move", code:"WONDERLAND", reward:"Mystic Wings", status:"À vérifier" },
    { id:"island-sparkles2025", game:"Island of Move", code:"SPARKLES2025", reward:"Rainbow Aura Effect", status:"À vérifier" },
    { id:"island-highscore", game:"Island of Move", code:"HIGHSCORE", reward:"Winner’s Wave Emote", status:"À vérifier" },
    { id:"island-moveit2025", game:"Island of Move", code:"MOVEIT2025", reward:"Cardio Crank Animation Pack", status:"À vérifier" },
    { id:"island-victoryrun", game:"Island of Move", code:"VICTORYRUN", reward:"Build It Backpack", status:"À vérifier" },
    { id:"island-diy", game:"Island of Move", code:"DIY", reward:"Kinetic Staff", status:"Répertorié actif" },
    { id:"island-getmoving", game:"Island of Move", code:"GETMOVING", reward:"Speedy Shades", status:"Répertorié actif" },
    { id:"island-settingthestage", game:"Island of Move", code:"SETTINGTHESTAGE", reward:"Build It Backpack", status:"Répertorié actif" },
    { id:"island-strikeapose", game:"Island of Move", code:"STRIKEAPOSE", reward:"Hustle Hat", status:"Répertorié actif" },
    { id:"island-victorylap", game:"Island of Move", code:"VICTORYLAP", reward:"Cardio Cans", status:"Répertorié actif" },
    { id:"island-worldalive", game:"Island of Move", code:"WORLDALIVE", reward:"Crystalline Companion", status:"Répertorié actif" },
    { id:"mansion-boardwalk", game:"Mansion of Wonder", code:"BOARDWALK", reward:"Ring of Flames", status:"Répertorié actif" },
    { id:"mansion-fxartist", game:"Mansion of Wonder", code:"FXARTIST", reward:"Artist Backpack", status:"Répertorié actif" },
    { id:"mansion-glimmer", game:"Mansion of Wonder", code:"GLIMMER", reward:"Head Slime", status:"Répertorié actif" },
    { id:"mansion-particlewizard", game:"Mansion of Wonder", code:"PARTICLEWIZARD", reward:"Tomes of the Magus", status:"Répertorié actif" },
    { id:"mansion-thingsgoboom", game:"Mansion of Wonder", code:"THINGSGOBOOM", reward:"Ghastly Aura", status:"Répertorié actif" }
  ];
  // Surcharges d’affichage réservées à l’administration ; elles ne modifient pas le catalogue public Roblox.
  const catalogOverrides = new Map();
  for (const item of eventRewards) {
    if (typeof item.verified !== "boolean") item.verified = false;
  }

  function getAdminAccounts() {
    return [
      { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD, code: process.env.ADMIN_ACCESS_CODE, role: "creator" },
      { username: process.env.ADMIN2_USERNAME, password: process.env.ADMIN2_PASSWORD, code: process.env.ADMIN2_ACCESS_CODE, role: "deputy" }
    ].filter(account => account.username && account.password && /^\d{6}$/.test(account.code || ""));
  }
  function configured(res) {
    const accounts = getAdminAccounts();
    if (accounts.length < 2 || !process.env.SESSION_SECRET) {
      res.status(503).json({ error: "Les deux comptes administrateur et le secret de session doivent être configurés dans Render." });
      return false;
    }
    if (accounts.some(account => account.password.length < 12) || process.env.SESSION_SECRET.length < 32) {
      res.status(503).json({ error: "Configuration de sécurité incomplète." });
      return false;
    }
    return true;
  }
  function sign(value) {
    return crypto.createHmac("sha256", process.env.SESSION_SECRET).update(value).digest("base64url");
  }
  function makeToken(user) {
    const payload = Buffer.from(JSON.stringify({ u: user, e: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url");
    return payload + "." + sign(payload);
  }
  function getSession(req) {
    const cookies = Object.fromEntries((req.headers.cookie || "").split(";").map(part => {
      const i = part.indexOf("=");
      if (i < 0) return ["", ""];
      try { return [part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1).trim())]; }
      catch (_) { return ["", ""]; }
    }));
    const parts = (cookies.vg_admin_session || "").split(".");
    if (parts.length !== 2) return null;
    const actual = Buffer.from(parts[1]);
    const expected = Buffer.from(sign(parts[0]));
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    try {
      const data = JSON.parse(Buffer.from(parts[0], "base64url").toString());
      if (!data || data.e <= Date.now()) return null;
      return getAdminAccounts().find(account => account.username === data.u) || null;
    } catch (_) { return null; }
  }
  function auth(req, res, next) {
    if (!configured(res)) return;
    if (!getSession(req)) return res.status(401).json({ error: "Connexion administrateur requise." });
    next();
  }
  function creatorOnly(req, res, next) {
    const account = getSession(req);
    if (!account || account.role !== "creator") return res.status(403).json({ error: "Cette fonction est réservée au compte créateur VGrobots." });
    next();
  }

  const attempts = new Map();
  app.get("/admin", (_req, res) => { res.set("Cache-Control", "no-store"); res.sendFile(path.join(__dirname, "public", "admin.html")); });
  app.post("/api/admin/login", (req, res) => {
    if (!configured(res)) return;
    const ip = req.ip || "unknown";
    const now = Date.now();
    const attempt = attempts.get(ip) || { count: 0, until: 0 };
    if (attempt.until > now) return res.status(429).json({ error: "Trop de tentatives. Réessaie dans quelques minutes." });
    const username = String(req.body?.username || "");
    const password = Buffer.from(String(req.body?.password || ""));
    const accessCode = Buffer.from(String(req.body?.accessCode || ""));
    const account = getAdminAccounts().find(candidate => {
      const expectedPassword = Buffer.from(candidate.password);
      const expectedCode = Buffer.from(candidate.code);
      const validPassword = password.length === expectedPassword.length && crypto.timingSafeEqual(password, expectedPassword);
      const validCode = accessCode.length === expectedCode.length && crypto.timingSafeEqual(accessCode, expectedCode);
      return candidate.username === username && validPassword && validCode;
    });
    if (!account) {
      attempt.count++;
      if (attempt.count >= 5) { attempt.count = 0; attempt.until = now + 10 * 60 * 1000; }
      attempts.set(ip, attempt);
      return res.status(401).json({ error: "Identifiants ou code incorrects." });
    }
    attempts.delete(ip);
    res.cookie("vg_admin_session", makeToken(username), {
      httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 8 * 60 * 60 * 1000
    });
    res.json({ ok: true, role: account.role });
  });
  app.post("/api/admin/logout", (_req, res) => {
    res.clearCookie("vg_admin_session", { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
    res.json({ ok: true });
  });
  app.get("/api/admin/session", (req, res) => {
    if (!configured(res)) return;
    const account = getSession(req);
    res.json({ authenticated: !!account, role: account?.role || null, username: account?.username || null });
  });

  app.get("/api/events", (_req, res) => res.json({ events: eventRewards, reports: reports.length }));
  app.post("/api/reports", (req, res) => {
    const { eventId, reason } = req.body || {};
    const allowed = ["Objet introuvable", "Mauvais lieu d’obtention", "Récompense déjà indisponible", "Information incorrecte", "Autre"];
    const item = eventRewards.find(entry => entry.id === eventId);
    if (!item) return res.status(404).json({ error: "Objet introuvable." });
    if (!allowed.includes(reason)) return res.status(400).json({ error: "Motif de signalement invalide." });
    reports.push({
      id: String(Date.now()) + "-" + Math.random().toString(36).slice(2, 8),
      eventId, eventName: item.name, reason,
      createdAt: new Date().toISOString(), status: "pending"
    });
    console.log("[SIGNALEMENT OBJET]", item.name, reason);
    res.status(201).json({ ok: true, status: "Signalé — vérification nécessaire" });
  });

  app.get("/api/admin/catalog-status", auth, (_req, res) => {
    if (typeof getCatalogStatus !== "function") return res.status(503).json({ error: "Statut du catalogue indisponible." });
    res.json(getCatalogStatus());
  });
  app.get("/api/admin/catalog", auth, (req, res) => {
    if (typeof getCatalogItems !== "function") return res.status(503).json({ error: "Liste du catalogue indisponible." });
    const items = getCatalogItems();
    const isCreator = getSession(req)?.role === "creator";
    res.json({
      updatedAt: getCatalogStatus?.().updatedAt || null,
      error: getCatalogStatus?.().error || null,
      items: Array.isArray(items) ? items.map(item => ({
        ...item,
        adminHidden: isCreator && catalogOverrides.get(String(item.id))?.hidden === true,
        adminNote: isCreator ? (catalogOverrides.get(String(item.id))?.note || "") : ""
      })) : []
    });
  });
  app.patch("/api/admin/catalog/:id", auth, creatorOnly, (req, res) => {
    const id = String(req.params.id || "");
    if (!/^\d{1,20}$/.test(id)) return res.status(400).json({ error: "Identifiant Roblox invalide." });
    const items = typeof getCatalogItems === "function" ? getCatalogItems() : [];
    const item = Array.isArray(items) ? items.find(entry => String(entry.id) === id) : null;
    if (!item) return res.status(404).json({ error: "Objet absent du catalogue actuellement chargé." });
    const previous = catalogOverrides.get(id) || { hidden: false, note: "" };
    const hidden = req.body?.hidden;
    const note = req.body?.note;
    if (typeof hidden !== "boolean" && typeof note !== "string") {
      return res.status(400).json({ error: "Aucune modification valide reçue." });
    }
    const next = {
      hidden: typeof hidden === "boolean" ? hidden : previous.hidden,
      note: typeof note === "string" ? note.trim().slice(0, 300) : previous.note
    };
    catalogOverrides.set(id, next);
    res.json({ ok: true, id, ...next, scope: "administration uniquement" });
  });

  app.post("/api/admin/refresh", auth, async (_req, res) => {
    if (typeof refreshCatalog !== "function") return res.status(503).json({ error: "Actualisation administrateur indisponible." });
    try {
      const result = await refreshCatalog();
      res.json({ ok: true, ...result });
    } catch (error) {
      res.status(error.status || 502).json({ error: error.message || "Impossible d’actualiser le catalogue." });
    }
  });

  app.post("/api/admin/site-audit", auth, creatorOnly, async (_req, res) => {
    const checkedAt = new Date().toISOString();
    const findings = [];
    let catalogRefresh = null;
    let catalogError = null;
    try {
      if (typeof refreshCatalog === "function") catalogRefresh = await refreshCatalog();
      else catalogError = "Actualisation du catalogue non configurée.";
    } catch (error) {
      catalogError = error.message || "Échec de l’actualisation du catalogue.";
    }

    const eventChecks = eventRewards.map(item => {
      const missing = [];
      if (!item.name) missing.push("nom manquant");
      if (!item.place) missing.push("lieu d’obtention manquant");
      if (!item.url) missing.push("lien manquant");
      if (!item.endDate || Number.isNaN(Date.parse(item.endDate))) missing.push("date de fin absente ou invalide");
      else if (Date.parse(item.endDate + "T23:59:59Z") < Date.now()) missing.push("date de fin dépassée : vérifier si la récompense est encore disponible");
      if (!item.verified) missing.push("vérification humaine non confirmée");
      return { id: item.id, name: item.name, ok: missing.length === 0, findings: missing };
    });
    const eventIssues = eventChecks.filter(item => !item.ok);
    if (eventIssues.length) findings.push({ section: "Événements", count: eventIssues.length, details: eventIssues });

    let catalog = null;
    if (typeof getCatalogStatus === "function") catalog = getCatalogStatus();
    const catalogItems = typeof getCatalogItems === "function" ? getCatalogItems() : [];
    const catalogChecks = Array.isArray(catalogItems) ? catalogItems.map(item => {
      const issues = [];
      if (!Number.isSafeInteger(Number(item.id)) || Number(item.id) <= 0) issues.push("identifiant Roblox invalide");
      if (!String(item.name || "").trim()) issues.push("nom manquant");
      let officialUrl = false;
      try {
        const parsed = new URL(String(item.url || ""));
        officialUrl = parsed.protocol === "https:" && (parsed.hostname === "roblox.com" || parsed.hostname === "www.roblox.com");
      } catch (_) {}
      if (!officialUrl) issues.push("lien officiel Roblox absent ou invalide");
      if (item.creator !== "Roblox" || item.creatorHasVerifiedBadge !== true) issues.push("créateur Roblox vérifié non confirmé");
      if (item.price != null && (!Number.isFinite(Number(item.price)) || Number(item.price) < 0)) issues.push("prix invalide");
      return { id: item.id, name: item.name, ok: issues.length === 0, findings: issues };
    }) : [];
    const invalidCatalogItems = catalogChecks.filter(item => !item.ok);
    if (catalogError) findings.push({ section: "Objets gratuits et payants", details: [catalogError] });
    else if (!catalog || !catalog.updatedAt) findings.push({ section: "Objets gratuits et payants", details: ["Aucune donnée de catalogue disponible pour contrôler les objets."] });
    else if (catalog.error) findings.push({ section: "Objets gratuits et payants", details: [catalog.error] });
    if (invalidCatalogItems.length) findings.push({ section: "Contrôle des objets du catalogue", count: invalidCatalogItems.length, details: invalidCatalogItems });

    const duplicateCodes = new Set();
    const seenCodes = new Set();
    const codeChecks = managedCodes.map(item => {
      const issues = [];
      const normalized = item.code.trim().toUpperCase();
      if (!item.game.trim()) issues.push("jeu manquant");
      if (!normalized) issues.push("code manquant");
      if (!item.reward.trim()) issues.push("récompense manquante");
      if (seenCodes.has(normalized)) { issues.push("code en doublon"); duplicateCodes.add(normalized); }
      seenCodes.add(normalized);
      if (item.status === "À vérifier") issues.push("statut à confirmer manuellement");
      return { id: item.id, game: item.game, code: item.code, ok: issues.length === 0, findings: issues };
    });
    const codeIssues = codeChecks.filter(item => !item.ok);
    if (codeIssues.length) findings.push({ section: "Codes de jeux", count: codeIssues.length, details: codeIssues });
    const gameIssues = managedGames.filter(item => !item.name.trim() || !item.url).map(item => ({ id: item.id, name: item.name, findings: ["informations du jeu incomplètes"] }));
    if (gameIssues.length) findings.push({ section: "Jeux", count: gameIssues.length, details: gameIssues });
    const report = {
      checkedAt,
      catalogRefresh,
      catalogError,
      catalog,
      totals: {
        events: eventRewards.length,
        eventsNeedingReview: eventIssues.length,
        games: managedGames.length,
        gameCodes: managedCodes.length,
        gameCodesNeedingReview: codeIssues.length,
        catalogItems: catalog?.itemCount ?? (Array.isArray(catalogItems) ? catalogItems.length : null),
        catalogItemsNeedingReview: invalidCatalogItems.length,
        findings: findings.length
      },
      findings
    };
    console.log("[AUDIT ADMIN]", JSON.stringify({ checkedAt, totals: report.totals }));
    res.json({ ok: true, report });
  });

  app.post("/api/admin/tasks", auth, creatorOnly, (req, res) => {
    const description = String(req.body?.description || "").trim();
    if (description.length < 5 || description.length > 2000) return res.status(400).json({ error: "Décris le problème en 5 à 2 000 caractères." });
    const task = {
      id: crypto.randomUUID(),
      type: "bug",
      description,
      createdAt: new Date().toISOString(),
      status: "À traiter"
    };
    tasks.unshift(task);
    if (tasks.length > 100) tasks.length = 100;
    console.log("[TACHE BUG ADMIN]", JSON.stringify(task));
    res.status(201).json({ ok: true, task });
  });
  app.get("/api/admin/tasks", auth, creatorOnly, (_req, res) => res.json({ tasks }));
  app.patch("/api/admin/tasks/:id", auth, creatorOnly, (req, res) => {
    const status = String(req.body?.status || "");
    if (!["À traiter", "En cours", "Terminé"].includes(status)) {
      return res.status(400).json({ error: "Statut de tâche invalide." });
    }
    const task = tasks.find(entry => entry.id === req.params.id);
    if (!task) return res.status(404).json({ error: "Tâche introuvable." });
    task.status = status;
    task.updatedAt = new Date().toISOString();
    res.json({ ok: true, task });
  });


  function validateManagedGame(body) {
    const name = String(body?.name || "").trim();
    const description = String(body?.description || "").trim();
    const rawUrl = String(body?.url || "").trim();
    if (!name || !rawUrl) return { error: "Le nom du jeu et son lien sont obligatoires." };
    if (name.length > 120 || description.length > 500) return { error: "Un champ dépasse la longueur autorisée." };
    let url;
    try { url = new URL(rawUrl); } catch (_) { return { error: "Lien du jeu invalide." }; }
    if (url.protocol !== "https:" || !["roblox.com", "www.roblox.com"].includes(url.hostname) || !url.pathname.startsWith("/games/")) {
      return { error: "Le lien doit être une page de jeu officielle Roblox (/games/...). " };
    }
    return { value: { name, description, url: url.toString() } };
  }
  app.get("/api/admin/games", auth, (_req, res) => res.json({ games: managedGames }));
  app.post("/api/admin/games", auth, (req, res) => {
    const checked = validateManagedGame(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const game = { id: crypto.randomUUID(), ...checked.value, createdAt: new Date().toISOString() };
    managedGames.unshift(game);
    res.status(201).json({ ok: true, game });
  });
  app.put("/api/admin/games/:id", auth, (req, res) => {
    const game = managedGames.find(entry => entry.id === req.params.id);
    if (!game) return res.status(404).json({ error: "Jeu introuvable." });
    const checked = validateManagedGame(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    Object.assign(game, checked.value, { updatedAt: new Date().toISOString() });
    res.json({ ok: true, game });
  });
  app.delete("/api/admin/games/:id", auth, (req, res) => {
    const index = managedGames.findIndex(entry => entry.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: "Jeu introuvable." });
    managedGames.splice(index, 1);
    res.json({ ok: true });
  });

  function validateManagedCode(body) {
    const game = String(body?.game || "").trim();
    const code = String(body?.code || "").trim();
    const reward = String(body?.reward || "").trim();
    const status = String(body?.status || "À vérifier");
    if (!game || !code || !reward) return { error: "Le jeu, le code et la récompense sont obligatoires." };
    if (game.length > 120 || code.length > 100 || reward.length > 180) return { error: "Un champ dépasse la longueur autorisée." };
    if (!["Répertorié actif", "À vérifier", "Expiré"].includes(status)) return { error: "Statut de code invalide." };
    return { value: { game, code, reward, status } };
  }
  app.get("/api/game-codes", (_req, res) => res.json({ codes: managedCodes.map(({ id, game, code, reward, status }) => ({ id, game, code, name: reward, status })) }));
  app.get("/api/admin/game-codes", auth, (_req, res) => res.json({ codes: managedCodes }));
  app.post("/api/admin/game-codes", auth, (req, res) => {
    const checked = validateManagedCode(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const entry = { id: crypto.randomUUID(), ...checked.value, createdAt: new Date().toISOString() };
    managedCodes.unshift(entry);
    res.status(201).json({ ok: true, code: entry });
  });
  app.put("/api/admin/game-codes/:id", auth, (req, res) => {
    const entry = managedCodes.find(item => item.id === req.params.id);
    if (!entry) return res.status(404).json({ error: "Code introuvable." });
    const checked = validateManagedCode(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    Object.assign(entry, checked.value, { updatedAt: new Date().toISOString() });
    res.json({ ok: true, code: entry });
  });
  app.delete("/api/admin/game-codes/:id", auth, (req, res) => {
    const index = managedCodes.findIndex(entry => entry.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: "Code introuvable." });
    managedCodes.splice(index, 1);
    res.json({ ok: true });
  });

  app.get("/api/admin/dashboard", auth, (_req, res) => {
    res.json({
      events: eventRewards,
      reports: reports.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    });
  });
  function validateEventInput(body) {
    const event = String(body?.event || "").trim();
    const name = String(body?.name || "").trim();
    const place = String(body?.place || "").trim();
    const endDate = String(body?.endDate || "").trim();
    const rawUrl = String(body?.url || "").trim();
    if (!event || !name || !place || !endDate || !rawUrl) return { error: "Tous les champs sont obligatoires." };
    if (event.length > 100 || name.length > 120 || place.length > 500) return { error: "Un champ dépasse la longueur autorisée." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || Number.isNaN(Date.parse(endDate + "T00:00:00Z")) || new Date(endDate + "T00:00:00Z").toISOString().slice(0, 10) !== endDate) return { error: "La date doit être une vraie date au format AAAA-MM-JJ." };
    let parsed;
    try { parsed = new URL(rawUrl); } catch (_) { return { error: "Lien invalide." }; }
    if (parsed.protocol !== "https:" || !["roblox.com", "www.roblox.com"].includes(parsed.hostname)) return { error: "Le lien doit être une adresse officielle https://www.roblox.com." };
    return { value: { event, name, place, endDate, url: parsed.toString() } };
  }

  app.post("/api/admin/events", auth, (req, res) => {
    const checked = validateEventInput(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const item = { id: crypto.randomUUID(), ...checked.value, status: "À vérifier", verified: false };
    eventRewards.push(item);
    res.status(201).json({ ok: true, item });
  });
  app.put("/api/admin/events/:id", auth, (req, res) => {
    const item = eventRewards.find(entry => entry.id === req.params.id);
    if (!item) return res.status(404).json({ error: "Événement introuvable." });
    const checked = validateEventInput(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    Object.assign(item, checked.value, { verified: false, status: "À vérifier" });
    res.json({ ok: true, item });
  });
  app.delete("/api/admin/events/:id", auth, (req, res) => {
    const index = eventRewards.findIndex(entry => entry.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: "Événement introuvable." });
    const [removed] = eventRewards.splice(index, 1);
    res.json({ ok: true, id: removed.id });
  });

  app.patch("/api/admin/events/:id", auth, (req, res) => {
    if (typeof req.body?.verified !== "boolean") return res.status(400).json({ error: "Valeur invalide." });
    const item = eventRewards.find(entry => entry.id === req.params.id);
    if (!item) return res.status(404).json({ error: "Objet introuvable." });
    item.verified = req.body.verified;
    item.status = item.verified ? "Vérifié" : "À vérifier";
    res.json({ ok: true, item: { id: item.id, verified: item.verified, status: item.status } });
  });
  app.patch("/api/admin/reports/:id", auth, (req, res) => {
    const status = req.body?.status;
    if (!["accepted", "rejected"].includes(status)) return res.status(400).json({ error: "Décision invalide." });
    const report = reports.find(entry => (entry.id || entry.reportId) === req.params.id);
    if (!report) return res.status(404).json({ error: "Signalement introuvable." });
    report.status = status;
    report.reviewedAt = new Date().toISOString();
    res.json({ ok: true, report: { id: report.id, status: report.status, reviewedAt: report.reviewedAt } });
  });
};
