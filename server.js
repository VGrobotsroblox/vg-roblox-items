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

const cuteCache = { items: [{"id":129831908598535,"name":"Capybara","price":55,"free":false,"creator":"Nesmetic","image":"https://www.roblox.com/asset-thumbnail/image?assetId=129831908598535&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/129831908598535"},{"id":18796913162,"name":"Capybara","price":50,"free":false,"creator":"DuckXander","image":"https://www.roblox.com/asset-thumbnail/image?assetId=18796913162&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/18796913162"},{"id":119479506169901,"name":"Capybara Pet (Grow A Garden)","price":95,"free":false,"creator":"Rawb's UGC & Outfits","image":"https://www.roblox.com/asset-thumbnail/image?assetId=119479506169901&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/119479506169901"},{"id":77779831486122,"name":"Capybara Shoulder Pet","price":55,"free":false,"creator":"MRCast","image":"https://www.roblox.com/asset-thumbnail/image?assetId=77779831486122&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/77779831486122"},{"id":131546054840527,"name":"Cat Shoulder Pet","price":55,"free":false,"creator":"theshua35","image":"https://www.roblox.com/asset-thumbnail/image?assetId=131546054840527&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/131546054840527"},{"id":73619333077712,"name":"Cute Kitten","price":55,"free":false,"creator":"RVO UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=73619333077712&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/73619333077712"},{"id":123916784208129,"name":"Derpy Chonk Cat Pet","price":75,"free":false,"creator":"Kunserva1","image":"https://www.roblox.com/asset-thumbnail/image?assetId=123916784208129&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/123916784208129"},{"id":116905926756597,"name":"Cute Bunny Shoulder Pet (gauche)","price":55,"free":false,"creator":"Animal World UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=116905926756597&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/116905926756597"},{"id":93470244297664,"name":"Cute Bunny Shoulder Pet (droite)","price":55,"free":false,"creator":"Animal World UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=93470244297664&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/93470244297664"},{"id":125792079848343,"name":"Cute Bunny","price":55,"free":false,"creator":"Social UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=125792079848343&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/125792079848343"},{"id":99443592280933,"name":"Chicken Shoulder Pet","price":55,"free":false,"creator":"RVO UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=99443592280933&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/99443592280933"},{"id":12653611115,"name":"Cute Penguin - Shoulder Pet","price":55,"free":false,"creator":"spideyrulz","image":"https://www.roblox.com/asset-thumbnail/image?assetId=12653611115&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/12653611115"},{"id":84889554511641,"name":"Classic Duck Shoulder Pet","price":55,"free":false,"creator":"Cynx's UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=84889554511641&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/84889554511641"},{"id":113256268082819,"name":"Derpy Duck Shoulder Pet","price":55,"free":false,"creator":"LordBeep_Boop","image":"https://www.roblox.com/asset-thumbnail/image?assetId=113256268082819&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/113256268082819"},{"id":11403259478,"name":"Cute Bear Shoulder Pet","price":55,"free":false,"creator":"Outstanding Move","image":"https://www.roblox.com/asset-thumbnail/image?assetId=11403259478&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/11403259478"},{"id":115796936126315,"name":"Cute Otter Shoulder Pet","price":55,"free":false,"creator":"AstralClaw","image":"https://www.roblox.com/asset-thumbnail/image?assetId=115796936126315&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/115796936126315"},{"id":16842316474,"name":"Dog Shoulder Pet","price":55,"free":false,"creator":"Animal UGC","image":"https://www.roblox.com/asset-thumbnail/image?assetId=16842316474&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/16842316474"},{"id":93134307699928,"name":"Cute Shoulder Dog Pompurin","price":55,"free":false,"creator":"UGCVERSES","image":"https://www.roblox.com/asset-thumbnail/image?assetId=93134307699928&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/93134307699928"},{"id":116255763254952,"name":"Cute Seal Pet","price":65,"free":false,"creator":"Vanilla Accessories","image":"https://www.roblox.com/asset-thumbnail/image?assetId=116255763254952&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/116255763254952"},{"id":121035178752292,"name":"Mini Seal Pet","price":65,"free":false,"creator":"We3k","image":"https://www.roblox.com/asset-thumbnail/image?assetId=121035178752292&width=420&height=420&format=png","url":"https://www.roblox.com/catalog/121035178752292"}], updatedAt: Date.now() };
// MIGNONS : uniquement des animaux entiers représentés comme petits compagnons 3D.
// Aucun vêtement, bandage, masque, chapeau, sac, filtre ou simple partie d'animal.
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