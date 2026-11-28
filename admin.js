const crypto = require("crypto");

module.exports = function registerAdmin(app, eventRewards, eventReports, options = {}) {
  const refreshCatalog = options.refreshCatalog;
  const getCatalogStatus = options.getCatalogStatus;
  // Données temporaires en mémoire : aucune base de données ni aucun service payant.
  const reports = eventReports;
  for (const item of eventRewards) {
    if (typeof item.verified !== "boolean") item.verified = false;
  }

  function getAdminAccounts() {
    return [
      { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD, code: process.env.ADMIN_ACCESS_CODE },
      { username: process.env.ADMIN2_USERNAME, password: process.env.ADMIN2_PASSWORD, code: process.env.ADMIN2_ACCESS_CODE }
    ].filter(account => account.username && account.password && /^\\d{6}$/.test(account.code || ""));
  }
  function configured(res) {
    const accounts = getAdminAccounts();
    if (!accounts.length || !process.env.SESSION_SECRET) {
      res.status(503).json({ error: "Connexion administrateur non configurée dans Render (identifiants, code à six chiffres ou secret de session manquant)." });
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
  function hasSession(req) {
    const cookies = Object.fromEntries((req.headers.cookie || "").split(";").map(part => {
      const i = part.indexOf("=");
      return i < 0 ? ["", ""] : [part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1).trim())];
    }));
    const parts = (cookies.vg_admin_session || "").split(".");
    if (parts.length !== 2) return false;
    const actual = Buffer.from(parts[1]);
    const expected = Buffer.from(sign(parts[0]));
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;
    try {
      const data = JSON.parse(Buffer.from(parts[0], "base64url").toString());
      return getAdminAccounts().some(account => account.username === data.u) && data.e > Date.now();
    } catch (_) { return false; }
  }
  function auth(req, res, next) {
    if (!configured(res)) return;
    if (!hasSession(req)) return res.status(401).json({ error: "Connexion administrateur requise." });
    next();
  }

  const attempts = new Map();
  app.get("/admin", (_req, res) => res.sendFile(require("path").join(__dirname, "public", "admin.html")));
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
    res.json({ ok: true });
  });
  app.post("/api/admin/logout", (_req, res) => {
    res.clearCookie("vg_admin_session", { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
    res.json({ ok: true });
  });
  app.get("/api/admin/session", (req, res) => {
    if (!configured(res)) return;
    res.json({ authenticated: hasSession(req) });
  });

  app.get("/api/events", (_req, res) => {
    res.json({ events: eventRewards, reports: reports.length });
  });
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
  app.post("/api/admin/refresh", auth, async (_req, res) => {
    if (typeof refreshCatalog !== "function") return res.status(503).json({ error: "Actualisation administrateur indisponible." });
    try {
      const result = await refreshCatalog();
      res.json({ ok: true, ...result });
    } catch (error) {
      res.status(error.status || 502).json({ error: error.message || "Impossible d’actualiser le catalogue." });
    }
  });

  app.get("/api/admin/dashboard", auth, (_req, res) => {
    res.json({
      events: eventRewards,
      reports: reports.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    });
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
    const report = reports.find(entry => entry.id === req.params.id);
    if (!report) return res.status(404).json({ error: "Signalement introuvable." });
    report.status = status;
    report.reviewedAt = new Date().toISOString();
    res.json({ ok: true, report: { id: report.id, status: report.status, reviewedAt: report.reviewedAt } });
  });
};
