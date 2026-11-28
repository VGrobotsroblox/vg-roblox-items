const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;
const API = "https://catalog.roblox.com/v1/search/items/details";
app.use(express.static(path.join(__dirname, "public")));
let cache = { items: [], updatedAt: 0 };
async function fetchItems() {
  const items = [];
  let cursor = "";
  for (let page = 0; page < 8; page++) {
    const p = new URLSearchParams({ Category: "1", CreatorTargetId: "1", CreatorType: "User", Limit: "30", SortType: "3" });
    if (cursor) p.set("Cursor", cursor);
    const response = await fetch(API + "?" + p.toString());
    if (!response.ok) throw new Error("Roblox API status " + response.status);
    const data = await response.json();
    for (const x of data.data || []) {
      if (Number(x.creatorTargetId) !== 1 || x.creatorType !== "User") continue;
      const id = Number(x.id), price = x.price == null ? null : Number(x.price);
      items.push({
        id, name: x.name || "Objet sans nom", price,
        free: price === 0 || String(x.priceStatus || "").toLowerCase() === "free",
        deadline: x.offSaleDeadline || null,
        image: "https://www.roblox.com/asset-thumbnail/image?assetId=" + id + "&width=420&height=420&format=png",
        url: "https://www.roblox.com/catalog/" + id
      });
    }
    cursor = data.nextPageCursor || "";
    if (!cursor) break;
  }
  return [...new Map(items.map(x => [x.id, x])).values()];
}
app.get("/api/items", async (_req, res) => {
  try {
    if (cache.updatedAt && Date.now() - cache.updatedAt < 60000) return res.json(cache);
    cache = { items: await fetchItems(), updatedAt: Date.now() };
    res.json(cache);
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: "Le catalogue Roblox est momentanément indisponible." });
  }
});
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log("VG ROBLOX ITEMS sur le port " + PORT));
