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
let cuteLastAttempt = 0;
let cuteRefreshPromise = null;
const CUTE_KEYWORDS = ["cat","bunny","puppy","bear","frog","duck","hamster","penguin","panda","fox","capybara","koala"];
const ANIMAL_NAME = /cat|kitty|kitten|bunny|rabbit|hare|puppy|dog|pup|bear|teddy|frog|duck|hamster|penguin|panda|fox|capybara|koala|axolotl|otter|raccoon|deer|cow|mouse|mice|pig|piggy|chicken|chick|bird|owl|bee|butterfly|shark|dolphin|whale|seal|turtle|tortoise|dragon|dinosaur|unicorn|sheep|goat|horse|pony|wolf|squirrel|hedgehog|snail|crab|octopus|fish|kitty/i;
async function searchCuteItems() {
  const found = new Map();
  for (const keyword of CUTE_KEYWORDS) {
    const params = new URLSearchParams({
      Category: "1",
      Subcategory: "19",
      Limit: "30",
      SortType: "1",
      Keyword: keyword
    });
    try {
      const response = await fetch(API + "?" + params.toString(), {
        headers: { Accept: "application/json", "User-Agent": "VG-ROBLOX-ITEMS/1.0" },
        signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) {
        console.warn("[MIGNONS] Recherche", keyword, "HTTP", response.status);
        continue;
      }
      const data = await response.json();
      for (const x of (data.data || [])) {
        const id = Number(x.id);
        const name = x.name || "Objet sans nom";
        if (!Number.isFinite(id) || found.has(id) || !ANIMAL_NAME.test(name)) continue;
        const price = x.price == null ? null : Number(x.price);
        found.set(id, {
          id, name, price,
          free: price === 0 || String(x.priceStatus || "").toLowerCase() === "free",
          creator: x.creatorName || "Créateur non indiqué",
          creatorTargetId: Number(x.creatorTargetId),
          creatorType: x.creatorType || "",
          creatorHasVerifiedBadge: x.creatorHasVerifiedBadge === true,
          deadline: x.offSaleDeadline || null,
          image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png",
          url: "https://www.roblox.com/catalog/" + id
        });
        if (found.size >= 20) break;
      }
    } catch (error) {
      console.warn("[MIGNONS] Recherche", keyword, "impossible :", error.message);
    }
    if (found.size >= 20) break;
  }
  return [...found.values()].slice(0, 20);
}
app.get("/api/cute-items", async (_req, res) => {
  const now = Date.now();
  if (cuteCache.updatedAt && now - cuteCache.updatedAt < CACHE_TTL) {
    return res.json({ items: cuteCache.items, updatedAt: cuteCache.updatedAt, error: null });
  }
  if (cuteLastError && now - cuteLastAttempt < ERROR_COOLDOWN) {
    return res.json({ items: cuteCache.items, updatedAt: cuteCache.updatedAt, error: cuteLastError });
  }
  if (!cuteRefreshPromise) {
    cuteLastAttempt = now;
    cuteRefreshPromise = searchCuteItems().then(items => {
      cuteCache.items = items;
      cuteCache.updatedAt = Date.now();
      cuteLastError = items.length < 20
        ? "Roblox n’a retourné que " + items.length + " objets animaux correspondants pour le moment."
        : null;
      return items;
    }).catch(error => {
      cuteLastError = error.message || "Recherche des objets animaux indisponible.";
      console.error("[MIGNONS]", cuteLastError);
      return cuteCache.items;
    }).finally(() => { cuteRefreshPromise = null; });
  }
  const items = await cuteRefreshPromise;
  res.json({ items, updatedAt: cuteCache.updatedAt, error: cuteLastError });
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