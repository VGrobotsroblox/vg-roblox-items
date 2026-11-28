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

const cuteCache = { items: [], updatedAt: 0 };
let cuteLastError = null;
const CUTE_KEYWORDS = ["cute","kawaii","kitty","cat","kitten","bunny","rabbit","plush","teddy","bear","puppy","pastel","chibi","frog","duck","hamster","flower","heart","cloud"];
async function searchCuteItems() {
  const found = new Map();
  for (const keyword of CUTE_KEYWORDS) {
    let cursor = null;
    const seenCursors = new Set();
    do {
      const params = new URLSearchParams({ Category: "1", Limit: "30", SortType: "3", Keyword: keyword });
      if (cursor) params.set("Cursor", cursor);
      const response = await fetch(API + "?" + params.toString(), { headers: { Accept: "application/json", "User-Agent": "VG-ROBLOX-ITEMS/1.0" }, signal: AbortSignal.timeout(12000) });
      if (response.status === 429) throw new Error("Roblox limite temporairement les recherches d’objets mignons.");
      if (!response.ok) throw new Error("Roblox API status " + response.status);
      const data = await response.json();
      for (const x of (data.data || [])) {
        const id = Number(x.id);
        if (!Number.isFinite(id) || found.has(id)) continue;
        const price = x.price == null ? null : Number(x.price);
        found.set(id, {
          id, name: x.name || "Objet sans nom", price,
          free: price === 0 || String(x.priceStatus || "").toLowerCase() === "free",
          creator: x.creatorName || "Créateur non indiqué",
          creatorTargetId: Number(x.creatorTargetId),
          creatorType: x.creatorType || "",
          creatorHasVerifiedBadge: x.creatorHasVerifiedBadge === true,
          deadline: x.offSaleDeadline || null,
          image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png",
          url: "https://www.roblox.com/catalog/" + id
        });
      }
      cursor = data.nextPageCursor || null;
      if (cursor && seenCursors.has(cursor)) cursor = null;
      if (cursor) seenCursors.add(cursor);
    } while (cursor);
  }
  return [...found.values()];
}
app.get("/api/cute-items", async (_req, res) => {
  if (cuteCache.updatedAt && Date.now() - cuteCache.updatedAt < CACHE_TTL) return res.json({ items: cuteCache.items, updatedAt: cuteCache.updatedAt, error: null });
  try {
    cuteCache.items = await searchCuteItems();
    cuteCache.updatedAt = Date.now();
    cuteLastError = null;
    res.json({ items: cuteCache.items, updatedAt: cuteCache.updatedAt, error: null });
  } catch (error) {
    cuteLastError = error.message || "Recherche des objets mignons indisponible.";
    console.error("[MIGNONS]", cuteLastError);
    res.json({ items: cuteCache.items, updatedAt: cuteCache.updatedAt, error: cuteLastError });
  }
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