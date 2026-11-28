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
const ERROR_COOLDOWN = 5 * 60 * 1000;

async function fetchItems() {
  // Une seule page par actualisation pour limiter les risques de réponse HTTP 429.
  const params = new URLSearchParams({
    Category: "1",
    CreatorTargetId: "1",
    CreatorType: "User",
    Limit: "30",
    SortType: "3"
  });

  const response = await fetch(API + "?" + params.toString(), {
    headers: { "Accept": "application/json", "User-Agent": "VG-ROBLOX-ITEMS/1.0" }
  });

  if (response.status === 429) {
    const retryAfter = response.headers.get("retry-after");
    throw new Error(retryAfter
      ? "Roblox limite temporairement les demandes. Réessaie dans " + retryAfter + " seconde(s)."
      : "Roblox limite temporairement les demandes (HTTP 429). Réessaie dans quelques minutes.");
  }
  if (!response.ok) throw new Error("Roblox API status " + response.status);

  const data = await response.json();
  const items = (data.data || [])
    .filter(x => Number(x.creatorTargetId) === 1 && x.creatorType === "User")
    .map(x => {
      const id = Number(x.id);
      const price = x.price == null ? null : Number(x.price);
      return {
        id,
        name: x.name || "Objet sans nom",
        price,
        free: price === 0 || String(x.priceStatus || "").toLowerCase() === "free",
        deadline: x.offSaleDeadline || null,
        image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png",
        url: "https://www.roblox.com/catalog/" + id
      };
    });

  return [...new Map(items.map(x => [x.id, x])).values()];
}

app.get("/api/items", async (_req, res) => {
  const now = Date.now();

  if (cache.updatedAt && now - cache.updatedAt < CACHE_TTL) {
    return res.json({ ...cache, error: null });
  }

  if (lastError && now - lastAttempt < ERROR_COOLDOWN) {
    return res.status(200).json({
      ...cache,
      error: lastError,
      retryInSeconds: Math.ceil((ERROR_COOLDOWN - (now - lastAttempt)) / 1000)
    });
  }

  lastAttempt = now;
  try {
    cache = { items: await fetchItems(), updatedAt: Date.now() };
    lastError = null;
    res.json({ ...cache, error: null });
  } catch (error) {
    lastError = error.message || "Catalogue Roblox momentanément indisponible.";
    console.error(lastError);
    res.status(200).json({
      ...cache,
      error: lastError,
      retryInSeconds: Math.ceil(ERROR_COOLDOWN / 1000)
    });
  }
});

app.get("*", (_req, res) =>
  res.sendFile(path.join(__dirname, "public", "index.html"))
);

app.listen(PORT, () => console.log("VG ROBLOX ITEMS sur le port " + PORT));
