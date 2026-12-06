/**
 * OutfitComponent — draws the "Outfit of the day" panel from an
 * OutfitEngine plan: headline, the day's numbers, one card per piece (picture,
 * name, why), what was left out and why, and a few tips.
 */
window.OutfitComponent = (function () {
  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function hourLabel(sec, tz) {
    const h = new Date((sec + tz) * 1000).getUTCHours();
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}${h < 12 ? "am" : "pm"}`;
  }

  function statsLine(c) {
    const parts = [
      c.minFeels === c.maxFeels ? `Feels ${c.maxFeels}°` : `Feels ${c.minFeels}° to ${c.maxFeels}°`
    ];
    if (c.snow) parts.push("Snow possible");
    else parts.push(c.rainLevel === 0 ? "Dry" : `Rain ${c.maxPop}%${c.rainMm >= 0.5 ? ` · ${c.rainMm < 2 ? c.rainMm.toFixed(1) : Math.round(c.rainMm)} mm` : ""}`);
    parts.push(`Wind to ${Math.max(c.maxGustKmh, c.maxWindKmh)} km/h`);
    return parts.join(" · ");
  }

  function picture(item) {
    if (item.photo) {
      return `<img class="outfit-photo" src="${esc(item.photo)}" alt="${esc(item.name)}" loading="lazy" />`;
    }
    if (window.OutfitArt) {
      return window.OutfitArt.svg(item.art, item.hex, { label: `${item.color} ${item.name}`, pattern: item.pattern });
    }
    return "";
  }

  function card(piece) {
    const item = piece.item;
    return `
      <article class="outfit-card" title="${esc(item.description)}">
        ${picture(item)}
        <header>
          <span class="outfit-slot">${esc(piece.slotLabel)}</span>
          <h3 class="outfit-name">${esc(item.name)}</h3>
        </header>
        <p class="outfit-why">${esc(piece.reason)}</p>
      </article>`;
  }

  /** Shows a short message in place of the outfit (loading, error, no data). */
  function setMessage(text) {
    const grid = $("outfit-grid");
    if ($("outfit-headline")) $("outfit-headline").textContent = text;
    if ($("outfit-stats")) $("outfit-stats").textContent = "";
    if ($("outfit-look")) $("outfit-look").textContent = "";
    if (grid) grid.innerHTML = "";
    ["outfit-skip", "outfit-tips"].forEach((id) => { if ($(id)) $(id).hidden = true; });
  }

  function render(plan) {
    if (!plan || !Array.isArray(plan.pieces) || plan.pieces.length === 0) {
      setMessage("Checking the forecast…");
      return;
    }
    const tz = plan.timezone || 0;
    const label = $("outfit-label");
    if (label) label.textContent = plan.label === "Tomorrow" ? "Outfit for tomorrow" : "Outfit of the day";

    $("outfit-headline").textContent = plan.headline;
    $("outfit-stats").textContent = statsLine(plan.conditions);

    const from = hourLabel(plan.window.start, tz);
    const to   = hourLabel(plan.window.end, tz);
    $("outfit-look").textContent =
      `${plan.vibeLabel} look (${(plan.look % plan.lookCount) + 1} of ${plan.lookCount}) · dressed for ${plan.label === "Tomorrow" ? "tomorrow" : "today"}, ${from} to ${to}`;

    $("outfit-grid").innerHTML = plan.pieces.map(card).join("");

    const skip = $("outfit-skip");
    if (skip) {
      skip.hidden = plan.skipped.length === 0;
      skip.textContent = plan.skipped.map((s) => s.reason).join(" ");
    }

    const tips = $("outfit-tips");
    if (tips) {
      tips.hidden = plan.tips.length === 0;
      tips.innerHTML = plan.tips.map((t) => `<li>${esc(t)}</li>`).join("");
    }
  }

  return { render, setMessage };
})();
