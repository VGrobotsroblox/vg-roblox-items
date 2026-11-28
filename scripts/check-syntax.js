const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

for (const file of ["admin.js", "server.js"]) {
  new vm.Script(fs.readFileSync(file, "utf8"), { filename: file });
  console.log("Syntaxe valide :", file);
}

function checkInlineScripts(file) {
  const html = fs.readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert(scripts.length > 0, "Aucun script intégré trouvé dans " + file);
  scripts.forEach((match, index) => {
    if (match[1].trim()) new vm.Script(match[1], { filename: file + " inline script " + index });
  });
  console.log("Scripts intégrés valides :", file);
}
checkInlineScripts("public/admin.html");
checkInlineScripts("public/index.html");

const admin = fs.readFileSync("admin.js", "utf8");
const html = fs.readFileSync("public/admin.html", "utf8");
const server = fs.readFileSync("server.js", "utf8");
const publicPage = fs.readFileSync("public/index.html", "utf8");

const requiredRoutes = [
  'app.get("/api/admin/session"',
  'app.get("/api/admin/dashboard"',
  'app.post("/api/admin/events"',
  'app.put("/api/admin/events/:id"',
  'app.delete("/api/admin/events/:id"',
  'app.post("/api/admin/games"',
  'app.put("/api/admin/games/:id"',
  'app.delete("/api/admin/games/:id"',
  'app.post("/api/admin/game-codes"',
  'app.put("/api/admin/game-codes/:id"',
  'app.delete("/api/admin/game-codes/:id"',
  'app.patch("/api/admin/tasks/:id"',
  'app.post("/api/admin/site-audit"',
  'app.post("/api/admin/catalog"',
  'app.put("/api/admin/catalog/:id"',
  'app.delete("/api/admin/catalog/:id"',
  'app.get("/api/game-codes"'
];
for (const route of requiredRoutes) assert(admin.includes(route), "Route absente : " + route);
assert(admin.includes('app.post("/api/admin/site-audit", auth, creatorOnly'), "Audit non réservé au créateur");
assert(admin.includes('app.post("/api/admin/tasks", auth, creatorOnly'), "Création de tâches non réservée au créateur");
assert(admin.includes('app.patch("/api/admin/catalog/:id", auth, creatorOnly'), "Réglages catalogue non réservés au créateur");
assert(admin.includes("crypto.timingSafeEqual"), "Comparaison sécurisée des identifiants absente");
assert((admin.match(/id:"(?:island|mansion)-/g) || []).length === 16, "Le référentiel initial doit contenir 16 codes de jeux");
assert(html.includes("renderManagedRecords"), "Gestion des jeux et codes absente de l'interface admin");
assert(html.includes("renderCatalogManager"), "Gestion des objets gratuits et payants absente de l'interface admin");
assert(["Liste","Ajouter","Modifier","Supprimer"].every(action => html.includes('["' + action + '","' + action + '"]')), "Boutons CRUD du catalogue incomplets");
assert(server.includes("getPublicCatalogItems()"), "Les objets gérés ne sont pas inclus dans le catalogue public");

assert(html.includes("Gestion du site"), "Catégorie Gestion du site absente");
assert(server.includes('require("./admin")'), "Le backend admin n'est pas branché au serveur");
assert(server.includes('app.use(express.json({ limit: "10kb" }))'), "Limite du corps JSON absente");
assert(publicPage.includes('fetch("/api/game-codes")'), "La liste publique des codes n'utilise pas le référentiel admin");
assert(admin.includes('app.get("/api/games"'), "La liste publique des jeux est absente");
assert(admin.includes('app.post("/api/games/:id/ratings"'), "L'API de notation publique est absente");
assert(publicPage.includes('data-open="public-games"'), "Accès public aux jeux absent de l'accueil");
assert(publicPage.includes('id="view-public-games"'), "Page publique des jeux absente");
assert(publicPage.includes('id="publicGames"'), "Liste publique des jeux absente");
assert(publicPage.includes('vgRobloxGameVoterV1'), "Identifiant de vote local absent");
assert(!admin.includes('app.post("/api/reports"'), "Une route admin masque les signalements du site public");
assert(server.includes("const { eventId, reportId, objectName, source, reason }"), "Le serveur ne prend pas en charge les signalements d’objets");
assert(admin.includes("revokedSessions.add(token)"), "La déconnexion ne révoque pas la session");
console.log("Contrôles des routes, rôles, codes et branchement serveur : OK");

const slash = String.fromCharCode(92);
const datePattern = new RegExp("^" + slash + "d{4}-" + slash + "d{2}-" + slash + "d{2}$");
const validDate = value => datePattern.test(value)
  && !Number.isNaN(Date.parse(value + "T00:00:00Z"))
  && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
assert(validDate("2026-12-31"), "Date valide refusée");
assert(!validDate("2026-02-30"), "Date impossible acceptée");
assert(!validDate("31-12-2026"), "Format de date incorrect accepté");
console.log("Tests de dates valides et invalides : OK");
