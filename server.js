const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;
const API = "https://catalog.roblox.com/v1/search/items/details";

app.use(express.static(path.join(__dirname, "public")));

let cache = { items: [], communityFreeItems: [], eventGuides: [], updatedAt: 0 };
let lastAttempt = 0;
let lastError = null;
const CACHE_TTL = 10 * 60 * 1000;
const ERROR_COOLDOWN = 5 * 60 * 1000;

async function searchCatalog(extraParams = {}) {
  const params = new URLSearchParams({
    Category: "1",
    Limit: "30",
    SortType: "3",
    ...extraParams
  });
  const response = await fetch(API + "?" + params.toString(), {
    headers: { "Accept": "application/json", "User-Agent": "VG-ROBLOX-ITEMS/1.0" }
  });
  if (response.status === 429) {
    throw new Error("Roblox limite temporairement les demandes (HTTP 429). Les résultats précédents sont conservés. Réessaie dans quelques minutes.");
  }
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
      creator: x.creatorName || "Créateur non indiqué",
      deadline: x.offSaleDeadline || null,
      image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png",
      url: "https://www.roblox.com/catalog/" + id
    };
  }).filter(x => Number.isFinite(x.id));
}


async function fetchEventGuides() {
  const searches = [
    '"Roblox" event free rewards items guide',
    'site:about.roblox.com/newsroom Roblox event rewards',
    'Roblox free UGC event items guide'
  ];
  const feeds = await Promise.allSettled(searches.map(async query => {
    const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
    const response = await fetch(url, { headers: { "User-Agent": "VG-ROBLOX-ITEMS/1.0", "Accept": "application/rss+xml, application/xml, text/xml" } });
    if (!response.ok) throw new Error("Flux de guides indisponible (" + response.status + ")");
    return response.text();
  }));
  const decode = value => value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const found = [];
  for (const feed of feeds) {
    if (feed.status !== "fulfilled") continue;
    const xml = feed.value;
    for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
      const item = match[1];
      const field = name => {
        const m = item.match(new RegExp("<" + name + ">([\\s\\S]*?)<\\/" + name + ">", "i"));
        return m ? decode(m[1].trim()) : "";
      };
      const title = field("title");
      const link = field("link");
      const sourceMatch = item.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
      const source = sourceMatch ? decode(sourceMatch[1].trim()) : "Guide Roblox";
      const pubDate = field("pubDate");
      if (!title || !link || !/roblox/i.test(title)) continue;
      if (!/event|événement|free|gratuit|reward|récompense|ugc|item/i.test(title)) continue;
      found.push({ title, link, source, pubDate });
    }
  }
  return [...new Map(found.map(x => [x.title + x.link, x])).values()].slice(0, 15);
}

async function fetchItems() {
  // Les deux recherches sont indépendantes : l'échec de l'une ne vide pas l'autre.
  const results = await Promise.allSettled([
    searchCatalog({ CreatorTargetId: "1", CreatorType: "User" }),
    searchCatalog({ MaxPrice: "0" })
  ]);
  const errors = [];
  if (results[0].status === "fulfilled") {
    cache.items = [...new Map(results[0].value.map(x => [x.id, x])).values()];
  } else errors.push("Catalogue officiel : " + results[0].reason.message);

  if (results[1].status === "fulfilled") {
    cache.communityFreeItems = [...new Map(results[1].value.filter(x => x.free).map(x => [x.id, x])).values()];
  } else errors.push("Objets gratuits communautaires : " + results[1].reason.message);

  if (results[2].status === "fulfilled") cache.eventGuides = results[2].value;\n  if (results.some(x => x.status === "fulfilled")) cache.updatedAt = Date.now();
  lastError = errors.length ? errors.join(" · ") : null;
}

app.get("/api/items", async (_req, res) => {
  const now = Date.now();
  if (lastError && now - lastAttempt < ERROR_COOLDOWN) {
    return res.json({
      ...cache,
      error: lastError,
      retryInSeconds: Math.ceil((ERROR_COOLDOWN - (now - lastAttempt)) / 1000)
    });
  }
  if (cache.updatedAt && now - cache.updatedAt < CACHE_TTL) {
    return res.json({ ...cache, error: null });
  }

  lastAttempt = now;
  try {
    await fetchItems();
    res.json({
      ...cache,
      error: lastError,
      retryInSeconds: lastError ? ERROR_COOLDOWN / 1000 : 0
    });
  } catch (error) {
    lastError = error.message || "Catalogue Roblox momentanément indisponible.";
    console.error(lastError);
    res.json({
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
