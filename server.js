const express = require("express");
const path = require("path");
const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "10kb" }));
const PORT = process.env.PORT || 3000;
const API = "https://catalog.roblox.com/v1/search/items/details";
app.use(express.static(path.join(__dirname, "public")));
let cache = { items: [], updatedAt: 0 };
const manualCatalogItems = new Map();
const catalogEdits = new Map();
const deletedCatalogIds = new Set();
function getPublicCatalogItems() {
  const official = cache.items
    .filter(item => !deletedCatalogIds.has(String(item.id)))
    .map(item => ({ ...item, ...(catalogEdits.get(String(item.id)) || {}) }));
  const officialIds = new Set(official.map(item => String(item.id)));
  return [...official, ...Array.from(manualCatalogItems.values()).filter(item => !officialIds.has(String(item.id)))];
}
const catalogManager = {
  getItems: getPublicCatalogItems,
  add(item) { manualCatalogItems.set(String(item.id), item); },
  update(id, changes) {
    const key = String(id);
    if (manualCatalogItems.has(key)) manualCatalogItems.set(key, { ...manualCatalogItems.get(key), ...changes });
    else catalogEdits.set(key, { ...(catalogEdits.get(key) || {}), ...changes });
  },
  remove(id) {
    const key = String(id);
    if (manualCatalogItems.has(key)) manualCatalogItems.delete(key);
    else { deletedCatalogIds.add(key); catalogEdits.delete(key); }
  },
  isManual(id) { return manualCatalogItems.has(String(id)); },
  exists(id) { return getPublicCatalogItems().some(item => String(item.id) === String(id)); }
};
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
let refreshPromise = null;
let lastManualRefreshAt = 0;
async function refreshItemsSingleFlight() {
  if (!refreshPromise) refreshPromise = fetchItems();
  try { await refreshPromise; }
  finally { refreshPromise = null; }
}
async function refreshItemsManually() {
  const now = Date.now();
  if (now - lastManualRefreshAt < 60 * 1000) {
    const error = new Error("Une actualisation manuelle vient déjà d’être effectuée. Réessaie dans une minute.");
    error.status = 429;
    throw error;
  }
  lastManualRefreshAt = now;
  await refreshItemsSingleFlight();
  return { updatedAt: cache.updatedAt, itemCount: cache.items.length };
}
function getCatalogStatus() {
  return { updatedAt: cache.updatedAt, itemCount: cache.items.length, error: lastError };
}
app.get("/api/items", async (_req, res) => {
  const now = Date.now();
  if (lastError && now - lastAttempt < ERROR_COOLDOWN) return res.json({ ...cache, items: getPublicCatalogItems(), error: lastError, retryInSeconds: Math.ceil((ERROR_COOLDOWN - (now - lastAttempt)) / 1000) });
  if (cache.updatedAt && now - cache.updatedAt < CACHE_TTL) return res.json({ ...cache, items: getPublicCatalogItems(), error: null });
  lastAttempt = now;
  try { await refreshItemsSingleFlight(); res.json({ ...cache, items: getPublicCatalogItems(), error: null, retryInSeconds: 0 }); }
  catch (error) { lastError = error.message || "Catalogue momentanément indisponible."; console.error(lastError); res.json({ ...cache, items: getPublicCatalogItems(), error: lastError, retryInSeconds: ERROR_COOLDOWN / 1000 }); }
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
require("./admin")(app, eventRewards, eventReports, { refreshCatalog: refreshItemsManually, getCatalogStatus, getCatalogItems: getPublicCatalogItems, catalogManager });
app.get("/api/events", (_req, res) => res.json({ events:eventRewards, reports:eventReports.length }));
app.post("/api/reports", express.json({ limit:"4kb" }), (req, res) => {
  const { eventId, reportId, objectName, source, reason } = req.body || {};
  const event = eventId ? eventRewards.find(x => x.id === eventId) : null;
  const id = event ? event.id : String(reportId || "");
  const name = event ? event.name : String(objectName || "");
  const origin = event ? "Événement" : String(source || "Objet");
  if (!id || id.length > 120 || !name.trim() || name.length > 160) return res.status(400).json({ error:"Objet invalide." });
  if (eventId && !event) return res.status(404).json({ error:"Événement introuvable." });
  const allowed = ["Objet introuvable","Mauvais lieu d’obtention","Récompense déjà indisponible","Information incorrecte","Autre"];
  if (!allowed.includes(reason)) return res.status(400).json({ error:"Motif de signalement invalide." });
  const report = { reportId:id, eventId:event ? event.id : null, eventName:name, source:origin, reason, createdAt:new Date().toISOString() };
  eventReports.push(report);
  console.log("[SIGNALEMENT OBJET]", JSON.stringify(report));
  res.status(201).json({ ok:true, status:"Signalé — vérification nécessaire" });
});
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log("VG ROBLOX ITEMS sur le port " + PORT));