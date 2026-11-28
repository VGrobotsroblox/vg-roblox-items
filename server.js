const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;
const API = "https://catalog.roblox.com/v1/search/items/details";
app.use(express.static(path.join(__dirname, "public")));
let cache = { items: [], updatedAt: 0 };
let lastAttempt = 0;
let lastError = null;
const CACHE_TTL = 60 * 60 * 1000;
const ERROR_COOLDOWN = 10 * 60 * 1000;
async function searchCatalog() {
  const params = new URLSearchParams({ Category: "1", Limit: "30", SortType: "3", CreatorTargetId: "1", CreatorType: "User" });
  const response = await fetch(API + "?" + params.toString(), { headers: { Accept: "application/json", "User-Agent": "VG-ROBLOX-ITEMS/1.0" }, signal: AbortSignal.timeout(12000) });
  if (response.status === 429) throw new Error("Roblox limite temporairement les demandes (HTTP 429).");
  if (!response.ok) throw new Error("Roblox API status " + response.status);
  const data = await response.json();
  return (data.data || []).map(x => {
    const id = Number(x.id);
    const price = x.price == null ? null : Number(x.price);
    return {
      id,
      name: x.name || "Objet sans nom",
      price,
      free: price === 0 || String(x.priceStatus || "").toLowerCase() === "free",
      creator: x.creatorName || "",
      creatorTargetId: Number(x.creatorTargetId),
      creatorType: x.creatorType || "",
      creatorHasVerifiedBadge: x.creatorHasVerifiedBadge === true,
      deadline: x.offSaleDeadline || null,
      image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png",
      url: "https://www.roblox.com/catalog/" + id
    };
  }).filter(x =>
    Number.isFinite(x.id) &&
    x.creatorTargetId === 1 &&
    x.creatorType === "User" &&
    x.creator === "Roblox" &&
    x.creatorHasVerifiedBadge === true
  );
}
async function fetchItems() {
  try {
    const officialItems = await searchCatalog();
    cache.items = [...new Map(officialItems.map(x => [x.id, x])).values()];
    cache.updatedAt = Date.now();
    lastError = null;
  } catch (error) {
    lastError = error.message || "Catalogue Roblox momentanément indisponible.";
    throw error;
  }
}
app.get("/api/items", async (_req, res) => {
  const now = Date.now();
  if (lastError && now - lastAttempt < ERROR_COOLDOWN) return res.json({ ...cache, error: lastError, retryInSeconds: Math.ceil((ERROR_COOLDOWN - (now - lastAttempt)) / 1000) });
  if (cache.updatedAt && now - cache.updatedAt < CACHE_TTL) return res.json({ ...cache, error: null });
  lastAttempt = now;
  try { await fetchItems(); res.json({ ...cache, error: null, retryInSeconds: 0 }); }
  catch (error) { lastError = error.message || "Catalogue momentanément indisponible."; console.error(lastError); res.json({ ...cache, error: lastError, retryInSeconds: ERROR_COOLDOWN / 1000 }); }
});

const cuteCache = { items: [{"id":11389441,"name":"Cute Kitty","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=11389441&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/11389441"},{"id":18876224761,"name":"Holdable Kawaii Cutesy Bunny Plushie","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=18876224761&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/18876224761"},{"id":5703030397,"name":"Cute Kitty Bandage","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=5703030397&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/5703030397"},{"id":6279540141,"name":"Cute Frog Beanie","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=6279540141&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/6279540141"},{"id":5620284370,"name":"Cutest Bunny Ears","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=5620284370&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/5620284370"},{"id":6377689712,"name":"Cute Lil' Black Goth Bunny Hood","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=6377689712&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/6377689712"},{"id":13989741745,"name":"Cute Kawaii Puppy Face Filter","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=13989741745&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/13989741745"},{"id":17164759881,"name":"Kawaii Pink Monkey Ear Headband","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=17164759881&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/17164759881"},{"id":5197156267,"name":"Cutesy Bear Hood","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=5197156267&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/5197156267"},{"id":7028693099,"name":"Pekin Duck Mask","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=7028693099&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/7028693099"},{"id":9057403727,"name":"Green Frog-Toad Head","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=9057403727&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/9057403727"},{"id":108993579885343,"name":"Cute Calico Kitty Hat","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=108993579885343&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/108993579885343"},{"id":95139281004266,"name":"White Easter Bunny Ears","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=95139281004266&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/95139281004266"},{"id":92823129302104,"name":"Cartoon Puppy Mask","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=92823129302104&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/92823129302104"},{"id":93307693770439,"name":"Cute Siamese Kitty Hat","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=93307693770439&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/93307693770439"},{"id":133239018488296,"name":"Panda Bucket Hat","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=133239018488296&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/133239018488296"},{"id":109080905688292,"name":"Cute Kitty Cat Ushanka Red/White","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=109080905688292&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/109080905688292"},{"id":110604549111380,"name":"Cute Kitty Cat Ushanka Pink/White","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=110604549111380&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/110604549111380"},{"id":82501002772511,"name":"Adorable Ducky Summer Set","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=82501002772511&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/82501002772511"},{"id":7104069343,"name":"Black Rabbit Bag","price":null,"free":false,"creator":"","image":"https://www.roblox.com/asset-thumbnail/image?assetId=7104069343&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/7104069343"}], updatedAt: Date.now() };
// Sélection fixe de 20 accessoires animaux répertoriés dans le catalogue Roblox.
// Les prix et noms de créateurs ne sont pas inventés : la fiche Roblox donne les informations à jour.
app.get("/api/cute-items", (_req, res) => {
  res.json({ items: cuteCache.items, updatedAt: cuteCache.updatedAt, error: null });
});

const eventRewards = [
  { id:"great-build-brickle-pebble", event:"The Great Build", name:"Brickle & Pebble", place:"Dans le hub The Great Build : placer 5 blocs sur la tour.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-patchbrick-cap", event:"The Great Build", name:"Patchbrick Cap", place:"Récompense de palier de la tour (1 million de blocs) ; condition personnelle à confirmer dans le jeu.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-snowcapped-brick-tails", event:"The Great Build", name:"Snowcapped Brick Tails", place:"Palier de 5 millions de blocs ; placer au moins 5 blocs sur la tour.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-terracotta-skyserpent", event:"The Great Build", name:"Terracotta Skyserpent", place:"Palier de 10 millions de blocs ; placer au moins 5 blocs sur la tour.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-ascendant-bloom", event:"The Great Build", name:"The Ascendant Bloom", place:"Palier de 20 millions de blocs ; condition personnelle à confirmer dans le jeu.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-skybound-monarch", event:"The Great Build", name:"Skybound Monarch", place:"Terminer l’obby dans le hub de l’événement.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-cloudtop-tower", event:"The Great Build", name:"Cloudtop Tower", place:"Trouver les 10 trophées dans le hub de l’événement.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-cloudbreaker-horns", event:"The Great Build", name:"Cloudbreaker Horns", place:"Réussir le contre-la-montre dans le hub de l’événement.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-golden-brick-circlet", event:"The Great Build", name:"Golden Brick Circlet", place:"Récupérer l’objet lancé dans le hub par un créateur Video Star participant.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" },
  { id:"great-build-sapphire-brick-circlet", event:"The Great Build", name:"Sapphire Brick Circlet", place:"Récupérer l’objet lancé dans le hub par un administrateur Roblox participant.", status:"À vérifier", endDate:"2026-11-30", url:"https://www.roblox.com/games/98487757108234/The-Great-Build" }
];
const eventReports = [];
app.get("/api/events", (_req, res) => res.json({ events:eventRewards, reports:eventReports.length }));
app.post("/api/reports", express.json({ limit:"4kb" }), (req, res) => {
  const { eventId, reason } = req.body || {};
  const event = eventRewards.find(x => x.id === eventId);
  if (!event) return res.status(404).json({ error:"Objet introuvable." });
  const allowed = ["Objet introuvable","Mauvais lieu d’obtention","Récompense déjà indisponible","Information incorrecte","Autre"];
  if (!allowed.includes(reason)) return res.status(400).json({ error:"Motif de signalement invalide." });
  const report = { eventId, eventName:event.name, reason, createdAt:new Date().toISOString() };
  eventReports.push(report);
  console.log("[SIGNALEMENT OBJET]", JSON.stringify(report));
  res.status(201).json({ ok:true, status:"Signalé — vérification nécessaire" });
});
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log("VG ROBLOX ITEMS sur le port " + PORT));