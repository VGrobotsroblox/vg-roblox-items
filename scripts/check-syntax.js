const fs = require("fs");
const vm = require("vm");

for (const file of ["admin.js", "server.js"]) {
  new vm.Script(fs.readFileSync(file, "utf8"), { filename: file });
  console.log("Syntaxe valide :", file);
}

const html = fs.readFileSync("public/admin.html", "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/i);
if (!match) throw new Error("Script de l'interface admin introuvable.");
new vm.Script(match[1], { filename: "public/admin.html inline script" });
console.log("Syntaxe valide : script intégré de public/admin.html");
