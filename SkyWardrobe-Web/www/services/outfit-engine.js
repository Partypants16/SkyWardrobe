/**
 * OutfitEngine — turns the day's weather into an outfit.
 *
 * Pure logic: no network, no DOM. The server runs it for /weather, the page
 * runs it again for "Another look", and the Android build can run it
 * on-device later. Same inputs give the same outfit (the variety comes from a
 * seed made of the day and the look number, not Math.random), so the server's
 * outfit and the page's always agree.
 *
 * How it decides
 *   1. Pick the hours that matter: the rest of today until 10pm, or tomorrow
 *      7am–10pm once it's evening.
 *   2. Summarise those hours from the 3-hourly forecast (plus the current
 *      reading): coldest and warmest "feels like", rain, wind, sun.
 *   3. Dress in layers: a base top for the warm part of the day, a mid layer
 *      and/or jacket for the cold part, rain or wind, then bottoms, shoes and
 *      up to three accessories for real needs (rain, sun, cold).
 *   4. Score every garment that fits (temperature, weather, the look's style,
 *      colours that go together) and explain each pick in one line.
 *
 * Exposed as window.OutfitEngine in the browser and module.exports in Node.
 */
const OutfitEngine = (function () {
  const LOOKS = [
    { key: "everyday", label: "Everyday" },
    { key: "smart",    label: "Smart casual" },
    { key: "active",   label: "Active" }
  ];

  const RAIN_POP        = 0.4;  // matches RainService.RAIN_PROB_THRESHOLD
  const WARM_ENOUGH     = 18;   // feels-like (°C) from which a jacket can come off
  const DAY_END_HOUR    = 22;
  const DAY_START_HOUR  = 7;
  const EVENING_HOUR    = 19;   // from here on, plan tomorrow
  const SLOT_SECONDS    = 3 * 3600;
  const HOOD_ARTS       = ["shell", "windbreaker", "parka"];

  const SLOT_LABELS = {
    top: "Top", layer: "Layer", outerwear: "Jacket", bottom: "Bottoms",
    footwear: "Shoes", accessory: "Extra"
  };

  // ── Small helpers ─────────────────────────────────────────────────────────
  function finite(n) { return typeof n === "number" && Number.isFinite(n); }
  function num(...vals) {
    for (const v of vals) {
      const n = Number(v);
      if (v !== null && v !== undefined && v !== "" && Number.isFinite(n)) return n;
    }
    return null;
  }
  function round(n) { return Math.round(n); }
  function capitalise(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function kmh(ms) { return Math.round(ms * 3.6); }

  /** FNV-1a hash → a stable number in [0, 1) for a seed string. */
  function seeded(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 100000) / 100000;
  }

  // ── Time helpers (all times are unix seconds, tz is the city's offset) ────
  function localHour(sec, tz) { return new Date((sec + tz) * 1000).getUTCHours(); }
  function localDayStart(sec, tz) { return Math.floor((sec + tz) / 86400) * 86400 - tz; }
  function dayKey(sec, tz) { return new Date((sec + tz) * 1000).toISOString().slice(0, 10); }

  function hourLabel(sec, tz) {
    const h = localHour(sec, tz);
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}${h < 12 ? "am" : "pm"}`;
  }

  function partOfDay(sec, tz) {
    const h = localHour(sec, tz);
    if (h < 5)  return "overnight";
    if (h < 12) return "in the morning";
    if (h < 17) return "in the afternoon";
    if (h < 21) return "in the evening";
    return "late tonight";
  }

  function rangeLabel(a, b, tz) {
    if (a === b) return `around ${hourLabel(a, tz)}`;
    return `${hourLabel(a, tz)}–${hourLabel(b, tz)}`;
  }

  // ── 1. Which hours to dress for ───────────────────────────────────────────
  function planWindow(now, tz) {
    const hour  = localHour(now, tz);
    const today = localDayStart(now, tz);
    if (hour >= EVENING_HOUR) {
      return { label: "Tomorrow", start: today + 86400 + DAY_START_HOUR * 3600, end: today + 86400 + DAY_END_HOUR * 3600 };
    }
    if (hour < 5) {
      return { label: "Today", start: today + DAY_START_HOUR * 3600, end: today + DAY_END_HOUR * 3600 };
    }
    return { label: "Today", start: now, end: Math.max(today + DAY_END_HOUR * 3600, now + 6 * 3600) };
  }

  function isWetMain(main) { return /rain|drizzle|thunder|shower/i.test(main || ""); }

  function forecastPoint(f) {
    return {
      dt:       f.dt,
      feels:    num(f.feels_like, f.temp),
      temp:     num(f.temp, f.feels_like),
      pop:      num(f.pop) ?? 0,
      rain:     num(f.rain_3h) ?? 0,
      snow:     num(f.snow_3h) ?? 0,
      wind:     num(f.wind_speed) ?? 0,
      gust:     num(f.wind_gust, f.wind_speed) ?? 0,
      main:     f.weather_main || "",
      clouds:   num(f.clouds),
      humidity: num(f.humidity),
      day:      f.pod ? f.pod === "d" : null,
      observed: false
    };
  }

  function currentPoint(c, now) {
    const main    = c.main || "";
    const raining = isWetMain(main) || isWetMain(c.description) || (num(c.rain_1h) ?? 0) > 0;
    const sunrise = num(c.sys?.sunrise);
    const sunset  = num(c.sys?.sunset);
    return {
      dt:       now,
      feels:    num(c.feels_like, c.temp),
      temp:     num(c.temp, c.feels_like),
      pop:      raining ? 1 : 0,
      rain:     0, // its rainfall is already part of the next forecast slot's total
      snow:     0,
      raining,
      snowing:  /snow/i.test(main),
      wind:     num(c.wind_speed) ?? 0,
      gust:     num(c.wind_gust, c.wind_speed) ?? 0,
      main,
      clouds:   num(c.clouds_all),
      humidity: num(c.humidity),
      day:      finite(sunrise) && finite(sunset) ? now >= sunrise && now <= sunset : null,
      observed: true
    };
  }

  function isWet(p) {
    if (p.raining) return true;
    if (p.rain >= 1) return true;
    return p.pop >= RAIN_POP && (p.rain >= 0.2 || isWetMain(p.main));
  }

  // ── 2. What those hours are like ──────────────────────────────────────────
  function summarise(points, forecastList, win, tz) {
    const withFeels = points.filter((p) => finite(p.feels));
    if (withFeels.length === 0) return null;

    let coldest = withFeels[0];
    let warmest = withFeels[0];
    for (const p of withFeels) {
      if (p.feels < coldest.feels) coldest = p;
      if (p.feels > warmest.feels) warmest = p;
    }
    const temps   = points.map((p) => p.temp).filter(finite);
    const wet     = points.filter(isWet);
    const rainMm  = points.reduce((s, p) => s + (p.observed ? 0 : p.rain), 0);
    const snow    = points.some((p) => p.snow > 0 || p.snowing || /snow/i.test(p.main));
    // A snowy slot's precipitation chance is about snow, not rain.
    const maxPop  = points
      .filter((p) => !(p.snow > 0 || p.snowing || /snow/i.test(p.main)))
      .reduce((m, p) => Math.max(m, p.pop), 0);
    const maxWind = points.reduce((m, p) => Math.max(m, p.wind), 0);
    const maxGust = points.reduce((m, p) => Math.max(m, p.gust, p.wind), 0);
    const hums    = points.map((p) => p.humidity).filter(finite);
    const avgHum  = hums.length ? hums.reduce((a, b) => a + b, 0) / hums.length : null;

    let rainLevel = 0;
    if (wet.length === 0) {
      rainLevel = maxPop >= 0.3 ? 1 : 0;
    } else if (rainMm >= 5 || wet.length >= 3) {
      rainLevel = 3;
    } else if (rainMm >= 0.8 || maxPop >= 0.6 || wet.some((p) => p.raining)) {
      rainLevel = 2;
    } else {
      rainLevel = 1;
    }

    let windLevel = 0;
    if (maxWind >= 11 || maxGust >= 17) windLevel = 2;
    else if (maxWind >= 7 || maxGust >= 12) windLevel = 1;

    const daylight = points.filter((p) => p.day !== false);
    const sunnyPts = daylight.filter((p) => finite(p.clouds) && p.clouds <= 40 && !isWet(p));
    const sunny    = sunnyPts.length >= 2 || (daylight.length === 1 && sunnyPts.length === 1);

    // Rain in the six hours before the window opens (e.g. overnight).
    const wetBefore = (forecastList || [])
      .map(forecastPoint)
      .some((p) => p.dt < win.start && p.dt >= win.start - 6 * 3600 && isWet(p));

    return {
      minFeels:  round(coldest.feels),
      maxFeels:  round(warmest.feels),
      coldAt:    coldest.dt,
      warmAt:    warmest.dt,
      minTemp:   temps.length ? round(Math.min(...temps)) : round(coldest.feels),
      maxTemp:   temps.length ? round(Math.max(...temps)) : round(warmest.feels),
      maxPop:    Math.round(maxPop * 100),
      rainMm:    Math.round(rainMm * 10) / 10,
      rainLevel,
      rainFrom:  wet.length ? wet[0].dt : null,
      rainTo:    wet.length ? wet[wet.length - 1].dt : null,
      wetBefore,
      snow,
      windLevel,
      maxWindKmh: kmh(maxWind),
      maxGustKmh: kmh(maxGust),
      sunny,
      humidity:  avgHum === null ? null : Math.round(avgHum),
      muggy:     avgHum !== null && avgHum >= 70 && (temps.length ? Math.max(...temps) : warmest.feels) >= 25
    };
  }

  // ── 3/4. Scoring ──────────────────────────────────────────────────────────
  /** 1 inside the band (a little less near its edges), fading to 0 four degrees outside. */
  function fitScore(item, t) {
    const lo = finite(item.minFeels) ? item.minFeels : -50;
    const hi = finite(item.maxFeels) ? item.maxFeels : 60;
    if (t < lo) return Math.max(0, 1 - (lo - t) / 4);
    if (t > hi) return Math.max(0, 1 - (t - hi) / 4);
    const half = Math.max(1, (hi - lo) / 2);
    const fromCentre = Math.abs(t - (lo + hi) / 2) / half;
    return 1 - 0.2 * fromCentre;
  }

  function styleScore(item, vibe) {
    const styles = item.styles || [];
    if (styles.includes(vibe)) return vibe === "active" ? 3.5 : 3;
    if (vibe === "active" && styles.includes("smart") && !styles.includes("everyday")) return -2;
    if (vibe === "smart" && styles.includes("active") && !styles.includes("everyday")) return -2;
    return 0;
  }

  function colourScore(item, picked) {
    let s = 0;
    const garments = picked.filter((p) => p.category !== "accessory");
    if (item.tone === "accent" && garments.some((p) => p.tone === "accent")) s -= 3;
    if (item.color !== "Black" && garments.some((p) => p.color === item.color)) s -= 1.5;
    const denim = ["jeans", "denimjacket"];
    if (denim.includes(item.art) && garments.some((p) => denim.includes(p.art) && p.art !== item.art)) s -= 3;
    return s;
  }

  /**
   * Picks the best candidate. `t` is the temperature the garment must suit,
   * `extra(item)` adds weather-specific points. If nothing fits the
   * temperature band, the closest garment is used rather than leaving a gap.
   */
  function choose(candidates, t, ctx, slot, extra) {
    if (candidates.length === 0) return null;
    const scoreOf = (item, fit) =>
      fit * 6 +
      styleScore(item, ctx.vibe) +
      colourScore(item, ctx.picked) +
      (extra ? extra(item) : 0) +
      seeded(`${ctx.seed}|${slot}|${item.id}`) * 2.2;

    let best = null;
    for (const item of candidates) {
      const fit = fitScore(item, t);
      if (fit <= 0) continue;
      const score = scoreOf(item, fit);
      if (!best || score > best.score) best = { item, score };
    }
    if (best) return best.item;

    // Nothing in range: take the garment whose band is nearest.
    const dist = (i) => Math.max(0, (i.minFeels ?? -50) - t, t - (i.maxFeels ?? 60));
    return candidates.slice().sort((a, b) => dist(a) - dist(b))[0];
  }

  // ── Reasons ───────────────────────────────────────────────────────────────
  function feelsRange(c) {
    return c.minFeels === c.maxFeels ? `${c.maxFeels}°` : `${c.minFeels}–${c.maxFeels}°`;
  }

  function rainWhen(c, tz) {
    if (c.rainFrom === null) return "at times";
    return rangeLabel(c.rainFrom, c.rainTo, tz);
  }

  function coldWhen(c, tz) { return c.maxFeels - c.minFeels >= 4 ? partOfDay(c.coldAt, tz) : "all day"; }

  // ── Main entry point ──────────────────────────────────────────────────────
  /**
   * @param {object} input
   * @param {Array}  input.items     wardrobe catalogue items
   * @param {object} [input.current] current weather (SkyWardrobe /weather shape)
   * @param {object} [input.forecast] forecast (SkyWardrobe /forecast shape: { city, list })
   * @param {number} [input.now]     unix seconds (defaults to the clock)
   * @param {number} [input.look]    0, 1, 2… cycles through the looks
   * @returns {object|null} the outfit plan, or null if there's no weather to go on
   */
  function planOutfit(input) {
    const items    = Array.isArray(input?.items) ? input.items : [];
    const current  = input?.current && !input.current.mock ? input.current : null;
    const list     = Array.isArray(input?.forecast?.list) ? input.forecast.list : [];
    const now      = finite(input?.now) ? input.now : Math.floor(Date.now() / 1000);
    const tz       = num(input?.forecast?.city?.timezone, input?.current?.timezone) ?? 0;
    const look     = Math.max(0, Math.floor(num(input?.look) ?? 0));
    const vibe     = LOOKS[look % LOOKS.length];

    if (items.length === 0) return null;

    const win = planWindow(now, tz);
    let points = list
      .map(forecastPoint)
      .filter((p) => p.dt >= win.start - SLOT_SECONDS / 2 && p.dt <= win.end && finite(p.feels));
    if (current && win.start === now) points.unshift(currentPoint(current, now));
    if (points.length === 0 && input?.current) points = [currentPoint(input.current, now)];
    if (points.length === 0) return null;
    points.sort((a, b) => a.dt - b.dt);

    const c = summarise(points, list, win, tz);
    if (!c) return null;

    // `chosen` is everything picked so far; colour scoring looks at it.
    const chosen = [];
    const ctx = { vibe: vibe.key, picked: chosen, seed: `${dayKey(win.start, tz)}|${look}` };
    const keep = (item) => { if (item) chosen.push(item); return item; };
    const pieces = [];
    const skipped = [];
    const tips = [];
    const add = (slot, item, reason) => {
      if (!item) return;
      pieces.push({ slot, slotLabel: SLOT_LABELS[slot], item: publicItem(item), reason });
    };

    const byCat = (cat) => items.filter((i) => i.category === cat);
    const swing = c.maxFeels - c.minFeels;
    const wet   = c.rainLevel >= 2;
    const dryOk = (i) => !(i.rainSensitive && (wet || c.snow));

    // Which layers the day calls for.
    const needOuter = c.minFeels < 16 || c.rainLevel >= 2 || c.snow ||
      (c.rainLevel === 1 && c.minFeels < 20) || (c.windLevel >= 1 && c.minFeels < 19);
    const needMid = (c.minFeels < 10 && c.maxFeels < 17) || c.minFeels < 5;

    // Bottoms first: they anchor the colours.
    const tBottom = (c.minFeels + c.maxFeels) / 2;
    const bottoms = byCat("bottom").filter((i) =>
      (i.minFeels ?? -50) <= c.minFeels + 4 && (i.maxFeels ?? 60) >= c.maxFeels - 6);
    const bottom = keep(choose(bottoms.length ? bottoms : byCat("bottom"), tBottom, ctx, "bottom",
      (i) => (c.muggy && i.breathable ? 2 : 0)));

    // Base top: dressed for the warm part, since layers cover the cold part.
    const tBase = c.maxFeels - 0.25 * swing;
    const base = keep(choose(byCat("top").filter((i) => i.layer === "base"), tBase, ctx, "top",
      (i) => (c.muggy && i.breathable ? 2 : 0)));

    // Pieces are listed top to toe, but chosen bottoms-first for colour.
    let baseReason;
    if ((needOuter || needMid) && swing < 4) {
      baseReason = `A warm base layer for ${feelsRange(c)}.`;
    } else if (needOuter || needMid) {
      baseReason = `Your base for the warmest part: ${c.maxFeels}°${swing >= 4 ? " " + partOfDay(c.warmAt, tz) : ""}.`;
    } else if (c.maxFeels >= 26) {
      baseReason = `Light and cool: it feels up to ${c.maxFeels}°${c.muggy ? " and muggy" : ""}.`;
    } else {
      baseReason = `Comfortable on its own: feels ${feelsRange(c)}.`;
    }

    let mid = null;
    if (needMid) {
      const tMid = (c.minFeels + c.maxFeels) / 2 - 1;
      mid = keep(choose(byCat("top").filter((i) => i.layer === "mid"), tMid, ctx, "layer"));
    }

    let outer = null;
    if (needOuter) {
      const pool = byCat("outerwear").filter((i) => {
        if (c.rainLevel >= 3 || c.snow) return (i.waterproof || 0) >= 2;
        if (c.rainLevel === 2) return (i.waterproof || 0) >= 1;
        return true;
      });
      outer = keep(choose(pool.length ? pool : byCat("outerwear"), c.minFeels, ctx, "outerwear", (i) => {
        let s = 0;
        const wp = i.waterproof || 0;
        if (c.rainLevel >= 2) s += wp >= 2 ? 4 : 0;
        if (c.rainLevel === 1) s += wp >= 1 ? 2 : -1;
        if (c.windLevel >= 1 && i.windproof) s += 2;
        if ((i.maxFeels ?? 60) < c.maxFeels - 6) s -= 2; // too heavy to carry through the warm part
        if (c.windLevel === 2 && c.rainLevel >= 1 && HOOD_ARTS.includes(i.art)) s += 2;
        return s;
      }));
    }

    // Shoes.
    const tFoot = (c.minFeels + c.maxFeels) / 2;
    const shoes = byCat("footwear").filter((i) => {
      if (c.snow) return (i.waterproof || 0) >= 2;
      if (wet) return (i.waterproof || 0) >= 1 && dryOk(i);
      return (i.minFeels ?? -50) <= c.minFeels + 6;
    });
    const shoe = keep(choose(shoes.length ? shoes : byCat("footwear"), tFoot, ctx, "footwear", (i) => {
      let s = 0;
      const wp = i.waterproof || 0;
      if (c.rainLevel >= 2 && wp >= 2) s += 3;
      if (c.rainLevel === 1 && i.rainSensitive) s -= 4;
      if (c.wetBefore && i.rainSensitive) s -= 2;
      if (c.maxFeels >= 24 && i.breathable) s += 1;
      return s;
    }));

    // Now list them top to toe, with reasons.
    add("top", base, baseReason);

    if (mid) {
      add("layer", mid, swing >= 4
        ? `Extra warmth for ${c.minFeels}° ${coldWhen(c, tz)}. Easy to take off later.`
        : `Extra warmth: it feels ${feelsRange(c)} all day.`);
    }

    if (outer) {
      const why = [];
      const wp = outer.waterproof || 0;
      if (c.snow && wp >= 2) {
        why.push("Waterproof and warm for snow.");
      } else if (c.rainLevel >= 2 && wp >= 1) {
        why.push(`${wp >= 2 ? "Waterproof" : "Shower-proof"} for rain ${rainWhen(c, tz)} (${c.maxPop}% chance).`);
      } else if (c.rainLevel === 1 && wp >= 1) {
        why.push(`Handles a passing shower (${c.maxPop}% chance).`);
      }
      if (c.minFeels < 16) why.push(`Warm enough for ${c.minFeels}°${swing >= 4 ? " " + coldWhen(c, tz) : ""}.`);
      if (c.windLevel >= 1 && outer.windproof) why.push(`Blocks wind gusting to ${c.maxGustKmh} km/h.`);
      if (why.length === 0) why.push(`A light layer for a ${c.minFeels}° start.`);
      add("outerwear", outer, why.slice(0, 2).join(" "));
    } else {
      skipped.push({ slot: "outerwear", slotLabel: SLOT_LABELS.outerwear,
        reason: `No jacket needed: it feels ${feelsRange(c)}${c.rainLevel === 0 ? " and stays dry" : ""}.` });
    }

    let bottomReason;
    if (bottom?.art === "shorts") bottomReason = `Warm all day: ${c.minFeels}° at the coolest.`;
    else if ((bottom?.maxFeels ?? 60) <= 14) bottomReason = `Insulated for ${c.minFeels}° ${coldWhen(c, tz)}.`;
    else if (c.muggy && bottom?.breathable) bottomReason = `Breathable for a muggy ${c.maxTemp}°.`;
    else bottomReason = `Right for ${feelsRange(c)}.`;
    add("bottom", bottom, bottomReason);

    let shoeReason;
    const shoeWp = shoe?.waterproof || 0;
    if (c.snow && shoeWp >= 2) shoeReason = "Waterproof with grip for snow and slush.";
    else if (c.rainLevel >= 1 && shoeWp >= 2) {
      shoeReason = c.rainMm >= 0.5
        ? `Waterproof: about ${c.rainMm < 2 ? c.rainMm.toFixed(1) : Math.round(c.rainMm)} mm of rain expected.`
        : "Waterproof, in case of showers.";
    } else if (c.wetBefore && !shoe?.rainSensitive) shoeReason = "Fine on paths still wet from earlier rain.";
    else if (c.maxFeels >= 24 && (shoe?.breathable || shoe?.art === "sandal")) shoeReason = `Cool for a ${c.maxFeels}° day.`;
    else if (c.rainLevel === 0) shoeReason = "Dry all day, so these are safe.";
    else shoeReason = "Comfortable for the day.";
    add("footwear", shoe, shoeReason);

    // Accessories, only for real needs (most important first, three at most).
    const needs = [];
    const umbrellaWanted = c.rainLevel >= 2 || (c.rainLevel === 1 && c.maxPop >= 50);
    if (umbrellaWanted && c.windLevel < 2 && !c.snow) needs.push("rain");
    if (c.minFeels <= 8 || c.snow) needs.push("cold-head");
    if (c.minFeels <= 2) needs.push("cold-hands");
    if (c.minFeels <= 4 || (c.minFeels <= 10 && c.windLevel >= 1)) needs.push("cold-neck");
    if (c.sunny && c.maxTemp >= 12) needs.push("sun");
    if (c.sunny && c.maxFeels >= 22 && !needs.includes("cold-head")) needs.push("sun-head");

    const accessoryReason = {
      "rain":       () => `Rain likely ${rainWhen(c, tz)}.`,
      "sun":        () => `Sunny spells, up to ${c.maxTemp}°.`,
      "sun-head":   () => `Shade for your face at ${c.maxFeels}°.`,
      "cold-head":  () => `It feels ${c.minFeels}° ${coldWhen(c, tz)}.`,
      "cold-neck":  () => (c.windLevel >= 1 ? "Keeps the wind off your neck." : `Extra warmth for ${c.minFeels}°.`),
      "cold-hands": () => `For cold hands at ${c.minFeels}°.`
    };
    for (const need of needs.slice(0, 3)) {
      const acc = keep(choose(byCat("accessory").filter((i) => i.need === need), 20, ctx, `acc-${need}`));
      if (acc) add("accessory", acc, accessoryReason[need]());
    }

    // ── Tips ────────────────────────────────────────────────────────────────
    if (umbrellaWanted && c.windLevel >= 2) {
      tips.push(`Too windy for an umbrella (gusts to ${c.maxGustKmh} km/h).${outer && HOOD_ARTS.includes(outer.art) ? " Put the hood up instead." : ""}`);
    }
    if ((outer || mid) && c.maxFeels >= WARM_ENOUGH && c.minFeels < WARM_ENOUGH - 2) {
      const warmUp = points.find((p) => p.dt > c.coldAt && p.feels >= WARM_ENOUGH && !isWet(p));
      if (warmUp) {
        const what = outer ? "jacket" : "extra layer";
        tips.push(`You can lose the ${what} from about ${hourLabel(warmUp.dt, tz)}, when it feels ${round(warmUp.feels)}°.`);
      }
    }
    if (c.rainLevel >= 1 && !c.snow && points.length >= 3) {
      let bestRun = null;
      let run = null;
      for (const p of points) {
        if (!isWet(p)) {
          run = run ? { from: run.from, to: p.dt, n: run.n + 1 } : { from: p.dt, to: p.dt, n: 1 };
          if (!bestRun || run.n > bestRun.n) bestRun = run;
        } else {
          run = null;
        }
      }
      if (bestRun && bestRun.n >= 2) tips.push(`Driest stretch: ${rangeLabel(bestRun.from, bestRun.to, tz)}.`);
    }
    if (c.rainLevel === 0 && c.wetBefore) {
      tips.push(`Rain clears before ${hourLabel(win.start, tz)}, but paths may still be wet.`);
    }
    if (c.muggy) tips.push(`Muggy (${c.humidity}% humidity): loose, breathable fabrics help.`);
    if (c.sunny && c.maxTemp >= 28) tips.push("Strong sun: find shade around midday and carry water.");
    if (c.minFeels <= 0) tips.push("Below freezing early on: watch for ice.");

    const plan = {
      version:    2,
      label:      win.label,
      window:     { start: win.start, end: win.end },
      timezone:   tz,
      headline:   headline(c, win, tz),
      conditions: c,
      look,
      lookCount:  LOOKS.length,
      vibe:       vibe.key,
      vibeLabel:  vibe.label,
      pieces,
      skipped,
      tips:       tips.slice(0, 3)
    };

    // Older clients read outfit.top / outfit.bottom / … directly.
    for (const slot of ["top", "bottom", "outerwear", "footwear", "accessory"]) {
      const p = pieces.find((x) => x.slot === slot);
      plan[slot] = p
        ? { name: p.item.name, description: p.item.description }
        : { name: slot === "outerwear" ? "No jacket needed" : "Nothing needed", description: skipped.find((s) => s.slot === slot)?.reason || "" };
    }
    return plan;
  }

  function headline(c, win, tz) {
    const f = c.maxFeels;
    const word = f <= 4 ? "freezing" : f <= 10 ? "cold" : f <= 15 ? "cool" : f <= 21 ? "mild" : f <= 27 ? "warm" : "hot";
    const parts = [`${word} ${win.label === "Tomorrow" ? "tomorrow" : "day"}`];
    const swing = c.maxFeels - c.minFeels;
    if (swing >= 6 && c.minFeels < 18) {
      const h = localHour(c.coldAt, tz);
      const chill = c.minFeels <= 12 ? "chilly" : "cool";
      if (h < 12) parts.push(`${chill} start`);
      else if (h >= 17) parts.push(c.minFeels <= 12 ? "chilly evening" : "cooler evening");
    }
    if (c.snow) parts.push("snow possible");
    else if (c.rainLevel >= 3) parts.push(`rain ${rainWhen(c, tz)}`);
    else if (c.rainLevel === 2) parts.push(`rain ${rainWhen(c, tz)}`);
    else if (c.rainLevel === 1) parts.push("chance of a shower");
    if (c.windLevel === 2) parts.push("very windy");
    else if (c.windLevel === 1) parts.push("breezy");
    else if (c.sunny && c.rainLevel === 0) parts.push("sunny");
    return capitalise(parts.join(", "));
  }

  function publicItem(i) {
    return {
      id: i.id, name: i.name, description: i.description, category: i.category,
      color: i.color, hex: i.hex, art: i.art, pattern: i.pattern || null, photo: i.photo || null
    };
  }

  return { planOutfit, planWindow, fitScore, LOOKS, _internal: { summarise, forecastPoint, currentPoint, isWet, seeded } };
})();

if (typeof window !== "undefined") window.OutfitEngine = OutfitEngine;
if (typeof module !== "undefined" && module.exports) module.exports = OutfitEngine;
