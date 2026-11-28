const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;
const API = "https://catalog.roblox.com/v1/search/items/details";
app.use(express.static(path.join(__dirname, "public")));
let cache = { items: [], updatedAt: 0 };
let lastAttempt = 0;
let lastError = null;
const CACHE_TTL = 10 * 60 * 1000;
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
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log("VG ROBLOX ITEMS sur le port " + PORT));