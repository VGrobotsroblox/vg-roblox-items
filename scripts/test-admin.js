const assert = require("node:assert/strict");
const express = require("express");
const registerAdmin = require("../admin");

process.env.ADMIN_USERNAME = "creator_test";
process.env.ADMIN_PASSWORD = "Creator-Test-Password-2026!";
process.env.ADMIN_ACCESS_CODE = "123456";
process.env.ADMIN2_USERNAME = "deputy_test";
process.env.ADMIN2_PASSWORD = "Deputy-Test-Password-2026!";
process.env.ADMIN2_ACCESS_CODE = "654321";
process.env.SESSION_SECRET = "test-only-session-secret-with-more-than-32-characters";

async function main() {
  const app = express();
  app.use(express.json({ limit: "10kb" }));
  const events = [{
    id: "event-test",
    event: "Événement test",
    name: "Récompense test",
    place: "Dans le jeu de test",
    endDate: "2027-12-31",
    url: "https://www.roblox.com/events/123/test",
    status: "À vérifier",
    verified: false
  }];
  const reports = [{
    reportId: "report-test",
    eventName: "Objet de test",
    source: "Objet",
    reason: "Autre",
    createdAt: new Date().toISOString(),
    status: "pending"
  }];
  const catalog = [{
    id: 12345,
    name: "Objet Roblox test",
    price: 0,
    free: true,
    creator: "Roblox",
    creatorHasVerifiedBadge: true,
    url: "https://www.roblox.com/catalog/12345"
  }];
  const status = { updatedAt: Date.now(), itemCount: catalog.length, error: null };
  registerAdmin(app, events, reports, {
    refreshCatalog: async () => ({ updatedAt: Date.now(), itemCount: catalog.length }),
    getCatalogStatus: () => status,
    getCatalogItems: () => catalog
  });

  const server = await new Promise(resolve => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const request = async (path, options = {}, cookie = "") => {
    const headers = { ...(options.headers || {}) };
    if (cookie) headers.Cookie = cookie;
    if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    return fetch(base + path, { ...options, headers });
  };
  const send = (method, body) => ({ method, body: JSON.stringify(body) });
  const expectStatus = async (response, expected, label) => {
    assert.equal(response.status, expected, label + " — statut HTTP");
    return response.headers.get("content-type")?.includes("application/json") ? response.json() : null;
  };

  try {
    let response = await request("/api/admin/login", send("POST", {
      username: "creator_test", password: "incorrect-password", accessCode: "123456"
    }));
    await expectStatus(response, 401, "Connexion refusée");

    response = await request("/api/admin/login", send("POST", {
      username: "creator_test", password: process.env.ADMIN_PASSWORD, accessCode: "123456"
    }));
    await expectStatus(response, 200, "Connexion créateur");
    const creatorCookie = response.headers.get("set-cookie")?.split(";")[0];
    assert.ok(creatorCookie?.startsWith("vg_admin_session="), "Cookie de session créateur absent");

    response = await request("/api/admin/login", send("POST", {
      username: "deputy_test", password: process.env.ADMIN2_PASSWORD, accessCode: "654321"
    }));
    await expectStatus(response, 200, "Connexion sous-chef");
    const deputyCookie = response.headers.get("set-cookie")?.split(";")[0];
    assert.ok(deputyCookie?.startsWith("vg_admin_session="), "Cookie de session sous-chef absent");

    let data = await (await request("/api/admin/session", {}, creatorCookie)).json();
    assert.equal(data.role, "creator");
    data = await (await request("/api/admin/session", {}, deputyCookie)).json();
    assert.equal(data.role, "deputy");

    response = await request("/api/admin/site-audit", send("POST", {}), deputyCookie);
    await expectStatus(response, 403, "Audit interdit au sous-chef");
    response = await request("/api/admin/tasks", send("POST", { description: "Test tâche interdite" }), deputyCookie);
    await expectStatus(response, 403, "Création de tâche interdite au sous-chef");
    response = await request("/api/admin/catalog/12345", send("PATCH", { hidden: true }), deputyCookie);
    await expectStatus(response, 403, "Modification du catalogue interdite au sous-chef");

    response = await request("/api/admin/catalog/12345", send("PATCH", { hidden: true, note: "Note de test" }), creatorCookie);
    await expectStatus(response, 200, "Modification catalogue créateur");
    data = await (await request("/api/admin/catalog", {}, deputyCookie)).json();
    assert.equal(data.items[0].adminHidden, false);
    assert.equal(data.items[0].adminNote, "");
    data = await (await request("/api/admin/catalog", {}, creatorCookie)).json();
    assert.equal(data.items[0].adminHidden, true);
    assert.equal(data.items[0].adminNote, "Note de test");

    response = await request("/api/admin/tasks", send("POST", { description: "Vérifier le formulaire de test" }), creatorCookie);
    data = await expectStatus(response, 201, "Création tâche créateur");
    const taskId = data.task.id;
    response = await request("/api/admin/tasks/" + taskId, send("PATCH", { status: "En cours" }), creatorCookie);
    data = await expectStatus(response, 200, "Changement statut tâche");
    assert.equal(data.task.status, "En cours");

    response = await request("/api/admin/events", send("POST", {
      event: "Test", name: "Objet", place: "Dans le jeu", endDate: "2027-02-30",
      url: "https://www.roblox.com/events/123/test"
    }), creatorCookie);
    await expectStatus(response, 400, "Date impossible refusée");
    response = await request("/api/admin/events", send("POST", {
      event: "Test", name: "Objet", place: "Dans le jeu", endDate: "2027-12-31",
      url: "https://www.roblox.com/events/123/test"
    }), creatorCookie);
    data = await expectStatus(response, 201, "Ajout événement");
    const eventId = data.item.id;
    response = await request("/api/admin/events/" + eventId, send("PUT", {
      event: "Test modifié", name: "Objet modifié", place: "Lieu modifié",
      endDate: "2027-12-31", url: "https://www.roblox.com/events/123/test"
    }), creatorCookie);
    await expectStatus(response, 200, "Modification événement");
    response = await request("/api/admin/events/" + eventId, { method: "DELETE" }, creatorCookie);
    await expectStatus(response, 200, "Suppression événement");

    response = await request("/api/admin/reports/report-test", send("PATCH", { status: "accepted" }), creatorCookie);
    data = await expectStatus(response, 200, "Traitement signalement");
    assert.equal(data.report.status, "accepted");

    response = await request("/api/admin/games", send("POST", {
      name: "Jeu test", url: "https://www.roblox.com/games/123/test", description: "Description"
    }), creatorCookie);
    data = await expectStatus(response, 201, "Ajout jeu");
    const gameId = data.game.id;
    let publicGames = await (await request("/api/games")).json();
    assert.equal(publicGames.games.length, 1, "Le jeu ajouté doit être visible publiquement");
    assert.equal(publicGames.games[0].name, "Jeu test");
    response = await request("/api/games/" + gameId + "/ratings", send("POST", { rating: 5, voterId: "test-voter-id-000001" }));
    data = await expectStatus(response, 201, "Notation publique du jeu");
    assert.equal(data.ratingAverage, 5);
    assert.equal(data.ratingCount, 1);
    response = await request("/api/games/" + gameId + "/ratings", send("POST", { rating: 4, voterId: "test-voter-id-000001" }));
    await expectStatus(response, 409, "Deuxième vote depuis le même navigateur refusé");
    response = await request("/api/games/" + gameId + "/ratings", send("POST", { rating: 6, voterId: "test-voter-id-000002" }));
    await expectStatus(response, 400, "Note supérieure à 5 refusée");
    response = await request("/api/admin/games/" + gameId, send("PUT", {
      name: "Jeu test modifié", url: "https://www.roblox.com/games/123/test", description: "Modifié"
    }), creatorCookie);
    await expectStatus(response, 200, "Modification jeu");
    response = await request("/api/admin/games/" + gameId, { method: "DELETE" }, creatorCookie);
    await expectStatus(response, 200, "Suppression jeu");

    response = await request("/api/admin/game-codes", send("POST", {
      game: "Jeu test", code: "TESTCODE", reward: "Récompense test", status: "À vérifier"
    }), creatorCookie);
    data = await expectStatus(response, 201, "Ajout code");
    const codeId = data.code.id;
    response = await request("/api/admin/game-codes/" + codeId, send("PUT", {
      game: "Jeu test", code: "TESTCODE", reward: "Récompense modifiée", status: "Expiré"
    }), creatorCookie);
    await expectStatus(response, 200, "Modification code");
    data = await (await request("/api/game-codes")).json();
    assert.ok(data.codes.some(item => item.code === "TESTCODE" && item.status === "Expiré"));
    response = await request("/api/admin/game-codes/" + codeId, { method: "DELETE" }, creatorCookie);
    await expectStatus(response, 200, "Suppression code");

    data = await (await request("/api/game-codes")).json();
    assert.equal(data.codes.length, 16, "Les 16 codes initiaux doivent être présents");
    response = await request("/api/admin/site-audit", send("POST", {}), creatorCookie);
    data = await expectStatus(response, 200, "Contrôle intégral");
    assert.equal(data.report.totals.gameCodes, 16);

    response = await request("/api/admin/logout", { method: "POST" }, creatorCookie);
    await expectStatus(response, 200, "Déconnexion");
    data = await (await request("/api/admin/session", {}, creatorCookie)).json();
    assert.equal(data.authenticated, false);

    console.log("Tests d’intégration admin réussis : connexion, rôles, catalogue, tâches, événements, signalements, jeux, codes, audit et déconnexion.");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
