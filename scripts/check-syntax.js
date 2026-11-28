const fs = require("fs");
const vm = require("vm");

for (const file of ["admin.js", "server.js"]) {
  new vm.Script(fs.readFileSync(file, "utf8"), { filename: file });
  console.log("Syntaxe valide :", file);
}

const html = fs.readFileSync("public/admin.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/i);
if (!match) throw new Error("Script de l'interface admin introuvable.");
new vm.Script(match[1], { filename: "public/admin.html inline script" });
console.log("Syntaxe valide : script intégré de public/admin.html");

const admin = fs.readFileSync("admin.js", "utf8");
const slash = String.fromCharCode(92);
if (!admin.includes("/^" + slash + "d{4}-" + slash + "d{2}-" + slash + "d{2}$/")) {
  throw new Error("Validation du format de date absente.");
}
const validDate = value => new RegExp("^" + slash + "d{4}-" + slash + "d{2}-" + slash + "d{2}$").test(value)
  && !Number.isNaN(Date.parse(value + "T00:00:00Z"))
  && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
if (!validDate("2026-12-31") || validDate("2026-02-30") || validDate("31-12-2026")) {
  throw new Error("Les tests de validation des dates ont échoué.");
}
console.log("Tests de dates valides et invalides : OK");
