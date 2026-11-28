const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;
const API = "https://catalog.roblox.com/v1/search/items/details";
app.use(express.static(path.join(__dirname, "public")));
let cache = { items: [], communityFreeItems: [], eventGuides: [], eventGuideSources: [], updatedAt: 0 };
let lastAttempt = 0;
let lastError = null;
const CACHE_TTL = 10 * 60 * 1000;
const ERROR_COOLDOWN = 10 * 60 * 1000;
async function searchCatalog(extraParams = {}) {
  const params = new URLSearchParams({ Category: "1", Limit: "30", SortType: "3", ...extraParams });
  const response = await fetch(API + "?" + params.toString(), { headers: { Accept: "application/json", "User-Agent": "VG-ROBLOX-ITEMS/1.0" }, signal: AbortSignal.timeout(12000) });
  if (response.status === 429) throw new Error("Roblox limite temporairement les demandes (HTTP 429).");
  if (!response.ok) throw new Error("Roblox API status " + response.status);
  const data = await response.json();
  return (data.data || []).map(x => {
    const id = Number(x.id);
    const price = x.price == null ? null : Number(x.price);
    return { id, name: x.name || "Objet sans nom", price, free: price === 0 || String(x.priceStatus || "").toLowerCase() === "free", creator: x.creatorName || "Créateur non indiqué", deadline: x.offSaleDeadline || null, image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png", url: "https://www.roblox.com/catalog/" + id };
  }).filter(x => Number.isFinite(x.id));
}
async function fetchEventGuides() {
  const sources = [
    { name: "Guides d'événements Roblox", query: "Roblox event free rewards items guide" },
    { name: "Actualités officielles Roblox", query: "site:about.roblox.com/newsroom Roblox event rewards" },
    { name: "Guides UGC gratuits", query: "Roblox free UGC event items guide" }
  ];
  const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const results = await Promise.allSettled(sources.map(async source => {
    const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(source.query) + "&hl=fr&gl=FR&ceid=FR:fr";
    const response = await fetch(url, { headers: { "User-Agent": "VG-ROBLOX-ITEMS/1.0", Accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const xmlText = await response.text();
    const guides = [];
    for (const match of xmlText.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
      const xml = match[1];
      const field = name => { const m = xml.match(new RegExp("<" + name + ">([\\s\\S]*?)<\\/" + name + ">", "i")); return m ? decode(m[1].trim()) : ""; };
      const title = field("title"), link = field("link"), pubDate = field("pubDate");
      const sm = xml.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
      const publisher = sm ? decode(sm[1].trim()) : source.name;
      if (title && link && /event|free|reward|ugc|item|événement|gratuit|récompense/i.test(title)) {
        guides.push({ title, link, source: publisher, sourceGroup: source.name, pubDate });
      }
    }
    return { source, guides };
  }));
  const found = [];
  const sourceStatus = results.map((result, index) => {
    if (result.status === "rejected") {
      console.error("Source guides indisponible (" + sources[index].name + "): " + (result.reason.message || result.reason));
      return { name: sources[index].name, ok: false, count: 0, error: result.reason.message || "Source indisponible" };
    }
    found.push(...result.value.guides);
    return { name: result.value.source.name, ok: true, count: result.value.guides.length, error: null };
  });
  const guides = [...new Map(found.map(x => [x.title + x.link, x])).values()].slice(0, 20);
  return { guides, sources: sourceStatus };
}
async function fetchItems() {
  const results = await Promise.allSettled([
    searchCatalog({ CreatorTargetId: "1", CreatorType: "User" }),
    searchCatalog({ MaxPrice: "0" }),
    fetchEventGuides()
  ]);
  const errors = [];
  if (results[0].status === "fulfilled") cache.items = [...new Map(results[0].value.map(x => [x.id, x])).values()];
  else errors.push("Catalogue officiel : " + results[0].reason.message);
  if (results[1].status === "fulfilled") cache.communityFreeItems = [...new Map(results[1].value.filter(x => x.free).map(x => [x.id, x])).values()];
  else errors.push("Objets gratuits communautaires : " + results[1].reason.message);
  if (results[2].status === "fulfilled") {
    cache.eventGuideSources = results[2].value.sources;
    if (results[2].value.sources.some(x => x.ok)) cache.eventGuides = results[2].value.guides;
    else errors.push("Guides : les trois sources sont momentanément indisponibles.");
  } else errors.push("Guides : " + results[2].reason.message);
  if (results.some(x => x.status === "fulfilled")) cache.updatedAt = Date.now();
  lastError = errors.length ? errors.join(" · ") : null;
}
app.get("/api/items", async (_req, res) => {
  const now = Date.now();
  if (lastError && now - lastAttempt < ERROR_COOLDOWN) return res.json({ ...cache, error: lastError, retryInSeconds: Math.ceil((ERROR_COOLDOWN - (now - lastAttempt)) / 1000) });
  if (cache.updatedAt && now - cache.updatedAt < CACHE_TTL) return res.json({ ...cache, error: null });
  lastAttempt = now;
  try { await fetchItems(); res.json({ ...cache, error: lastError, retryInSeconds: lastError ? ERROR_COOLDOWN / 1000 : 0 }); }
  catch (error) { lastError = error.message || "Catalogue momentanément indisponible."; console.error(lastError); res.json({ ...cache, error: lastError, retryInSeconds: ERROR_COOLDOWN / 1000 }); }
});
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log("VG ROBLOX ITEMS sur le port " + PORT));