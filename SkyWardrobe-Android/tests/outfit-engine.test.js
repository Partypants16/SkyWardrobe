const test = require("node:test");
const assert = require("node:assert/strict");
const OutfitEngine = require("../www/services/outfit-engine.js");
const Catalog = require("../www/data/wardrobe-catalog.js");
const OutfitArt = require("../www/components/outfit-art.js");

// Melbourne time (UTC+11). TOMORROW is local midnight a day from a fixed date,
// so the tests never depend on the real clock.
const TZ = 39600;
const MIDNIGHT = Math.floor(Date.UTC(2026, 11, 7) / 1000) - TZ; // 7 Dec 2026 00:00 local
const at = (h) => MIDNIGHT + h * 3600;

/** A forecast of 3-hourly slots from local midnight, with `fn(hour)` giving each slot's weather. */
function forecast(fn) {
  return {
    city: { timezone: TZ },
    list: Array.from({ length: 9 }, (_, i) => {
      const h = i * 3;
      return { dt: at(h), pod: h >= 6 && h <= 18 ? "d" : "n", pop: 0, rain_3h: 0, snow_3h: 0, clouds: 50, humidity: 55, wind_speed: 3, wind_gust: 5, weather_main: "Clouds", ...fn(h) };
    })
  };
}

function plan(fc, opts = {}) {
  return OutfitEngine.planOutfit({ items: Catalog.items, forecast: fc, now: at(8), ...opts });
}
const slot = (p, s) => p.pieces.filter((x) => x.slot === s);
const item = (id) => Catalog.items.find((i) => i.id === id);

// ── Catalogue ────────────────────────────────────────────────────────────────
test("catalogue: ids are unique and every garment has a drawing", () => {
  const ids = Catalog.items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const i of Catalog.items) {
    assert.ok(OutfitArt.arts.includes(i.art), `${i.id} uses unknown art "${i.art}"`);
    assert.match(i.hex, /^#[0-9a-f]{6}$/i, `${i.id} has a bad colour`);
  }
});

test("art: every drawing renders as an SVG with its label", () => {
  for (const art of OutfitArt.arts) {
    const svg = OutfitArt.svg(art, "#336699", { label: `Navy ${art}` });
    assert.match(svg, /^<svg[^>]+viewBox="0 0 120 120"/);
    assert.ok(svg.includes(`aria-label="Navy ${art}"`));
    assert.ok(svg.endsWith("</svg>"));
  }
});

// ── Which hours ──────────────────────────────────────────────────────────────
test("window: in the evening it dresses you for tomorrow, 7am to 10pm", () => {
  const w = OutfitEngine.planWindow(at(20), TZ);
  assert.equal(w.label, "Tomorrow");
  assert.equal(w.start, at(24 + 7));
  assert.equal(w.end, at(24 + 22));
});

test("window: during the day it covers the rest of today", () => {
  const w = OutfitEngine.planWindow(at(10), TZ);
  assert.equal(w.label, "Today");
  assert.equal(w.start, at(10));
  assert.equal(w.end, at(22));
});

test("tonight's rain does not put an umbrella in tomorrow's dry outfit", () => {
  const fc = forecast((h) => (h <= 6 ? { pop: 1, rain_3h: 3, weather_main: "Rain" } : { temp: 20, feels_like: 20 }));
  fc.list = fc.list.concat(forecast((h) => ({ dt: at(24 + h), temp: 20, feels_like: 20 })).list);
  const p = plan(fc, { now: at(21) });
  assert.equal(p.label, "Tomorrow");
  assert.equal(p.conditions.rainLevel, 0);
  assert.ok(!slot(p, "accessory").some((a) => a.item.id === "umbrella"));
});

// ── Dressing for the weather ────────────────────────────────────────────────
test("hot, dry, sunny day: no jacket, something light, sun protection", () => {
  const p = plan(forecast((h) => ({ temp: 27 + (h > 9 ? 5 : 0), feels_like: 28 + (h > 9 ? 5 : 0), clouds: 5, weather_main: "Clear" })));
  assert.equal(slot(p, "outerwear").length, 0);
  assert.equal(p.skipped[0].slot, "outerwear");
  assert.ok(item(slot(p, "top")[0].item.id).maxFeels >= 30);
  assert.ok(slot(p, "accessory").some((a) => a.item.id === "sunglasses"));
});

test("cold, wet, very windy day: warm layers, waterproof jacket and shoes, no umbrella", () => {
  const p = plan(forecast(() => ({ temp: 4, feels_like: 0, pop: 0.9, rain_3h: 3, wind_speed: 13, wind_gust: 20, weather_main: "Rain", clouds: 100 })));
  const jacket = item(slot(p, "outerwear")[0].item.id);
  const shoes  = item(slot(p, "footwear")[0].item.id);
  assert.equal(jacket.waterproof, 2);
  assert.equal(shoes.waterproof, 2);
  assert.equal(slot(p, "layer").length, 1, "a mid layer under the jacket");
  assert.ok(!slot(p, "accessory").some((a) => a.item.id === "umbrella"), "too windy for an umbrella");
  assert.ok(p.tips.some((t) => /too windy for an umbrella/i.test(t)));
  assert.ok(slot(p, "accessory").some((a) => a.item.id === "beanie-grey"));
});

test("rainy day: never suede or canvas shoes", () => {
  for (let look = 0; look < 6; look++) {
    const p = plan(forecast(() => ({ temp: 16, feels_like: 15, pop: 0.8, rain_3h: 2, weather_main: "Rain" })), { look });
    const shoes = item(slot(p, "footwear")[0].item.id);
    assert.ok(!shoes.rainSensitive, `look ${look} picked ${shoes.id}`);
    assert.ok((shoes.waterproof || 0) >= 1);
  }
});

test("cool morning, warm afternoon: dressed for the warm part plus a jacket that can come off", () => {
  const p = plan(forecast((h) => ({ temp: h < 11 ? 11 : 22, feels_like: h < 11 ? 10 : 22 })));
  assert.equal(slot(p, "outerwear").length, 1);
  assert.ok(item(slot(p, "top")[0].item.id).maxFeels >= 20, "base top suits the afternoon");
  assert.ok(p.tips.some((t) => /lose the jacket/i.test(t)));
});

test("shorts only when it is warm all day", () => {
  for (let look = 0; look < 6; look++) {
    const p = plan(forecast((h) => ({ temp: h < 11 ? 12 : 28, feels_like: h < 11 ? 12 : 28 })), { look });
    assert.notEqual(slot(p, "bottom")[0].item.art, "shorts", `look ${look}`);
  }
});

test("snow: waterproof boots and jacket, and no talk of rain", () => {
  const p = plan(forecast(() => ({ temp: -2, feels_like: -6, pop: 0.8, snow_3h: 2, weather_main: "Snow", clouds: 100 })));
  assert.equal(item(slot(p, "footwear")[0].item.id).waterproof, 2);
  assert.equal(item(slot(p, "outerwear")[0].item.id).waterproof, 2);
  assert.ok(!slot(p, "accessory").some((a) => a.item.id === "umbrella"));
  assert.ok(!p.tips.some((t) => /driest/i.test(t)));
});

// ── Looks and repeatability ─────────────────────────────────────────────────
test("same day and look → same outfit; looks cycle Everyday, Smart casual, Active", () => {
  const fc = forecast((h) => ({ temp: 15 + h / 3, feels_like: 14 + h / 3 }));
  const a = plan(fc, { look: 0 });
  const b = plan(fc, { look: 0 });
  assert.deepEqual(a.pieces.map((p) => p.item.id), b.pieces.map((p) => p.item.id));
  assert.deepEqual([0, 1, 2, 3].map((look) => plan(fc, { look }).vibeLabel), ["Everyday", "Smart casual", "Active", "Everyday"]);
});

test("every piece has a reason, and older clients still get outfit.top/bottom/…", () => {
  const p = plan(forecast(() => ({ temp: 18, feels_like: 18 })));
  for (const piece of p.pieces) assert.ok(piece.reason && piece.reason.length > 5, piece.slot);
  for (const s of ["top", "bottom", "outerwear", "footwear", "accessory"]) assert.equal(typeof p[s].name, "string");
});

test("mock current weather alone still gives an outfit (server fallback mode)", () => {
  const p = OutfitEngine.planOutfit({
    items: Catalog.items, now: at(10),
    current: { temp: 15, feels_like: 14.5, humidity: 62, wind_speed: 4.1, main: "Clear", description: "clear sky", timezone: TZ, mock: true }
  });
  assert.ok(p && p.pieces.length >= 4);
});

test("no wardrobe or no weather → null, not a crash", () => {
  assert.equal(OutfitEngine.planOutfit({ items: [], forecast: forecast(() => ({})) }), null);
  assert.equal(OutfitEngine.planOutfit({ items: Catalog.items }), null);
});
