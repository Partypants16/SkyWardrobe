/**
 * OutfitArt — flat illustrations of every garment, drawn in code as SVG.
 *
 * One drawing per kind of garment (`art` in the wardrobe catalogue), coloured
 * with the garment's own colour, so a navy hoodie and a grey hoodie share a
 * drawing but not a colour. Nothing is downloaded and there's nothing to
 * license. If a catalogue item has a `photo`, the outfit card shows that
 * instead.
 *
 * OutfitArt.svg(art, hex, { label, pattern }) → an SVG string (120×120 box).
 * Exposed as window.OutfitArt in the browser and module.exports in Node.
 */
const OutfitArt = (function () {
  let _uid = 0;

  // ── Colour helpers ──────────────────────────────────────────────────────
  function rgb(hex) {
    const h = String(hex || "#888888").replace("#", "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0").slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  }
  function toHex(c) { return "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); }
  /** amt > 0 lightens towards white, amt < 0 darkens towards black. */
  function mix(hex, amt) {
    const c = rgb(hex);
    return toHex(c.map((v) => (amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  }
  function luminance(hex) {
    const [r, g, b] = rgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function palette(hex) {
    const dark = luminance(hex) < 0.06;
    return {
      fill:  hex,
      shade: mix(hex, dark ? 0.12 : -0.13),
      deep:  mix(hex, dark ? 0.24 : -0.3),
      hi:    mix(hex, dark ? 0.3 : 0.32),
      line:  dark ? mix(hex, 0.5) : mix(hex, -0.52)
    };
  }

  // Shared outline style.
  function o(P, w = 2.2) { return `stroke="${P.line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`; }
  function detail(P, w = 1.5, extra = "") { return `fill="none" stroke="${P.line}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="0.75" ${extra}`; }
  function stitch(colour) { return `fill="none" stroke="${colour}" stroke-width="1.2" stroke-dasharray="2.2 2" stroke-linecap="round"`; }

  // ── Body outlines reused by several garments ─────────────────────────────
  const TEE   = "M40 22 L50 18 Q60 25 70 18 L80 22 L101 38 L92 51 L82 45 L82 104 L38 104 L38 45 L28 51 L19 38 Z";
  const LONG  = "M40 22 L50 18 Q60 25 70 18 L80 22 L93 31 L104 90 L92 93 L82 50 L82 104 L38 104 L38 50 L28 93 L16 90 L27 31 Z";
  const TURTLE = "M40 22 L50 20 L70 20 L80 22 L93 31 L104 90 L92 93 L82 50 L82 104 L38 104 L38 50 L28 93 L16 90 L27 31 Z";
  const JACKET = "M38 24 L49 19 L71 19 L82 24 L95 33 L106 92 L94 95 L84 54 L84 106 L36 106 L36 54 L26 95 L14 92 L25 33 Z";
  const CROPPED = "M38 24 L49 19 L71 19 L82 24 L95 33 L106 92 L94 95 L84 54 L84 96 L36 96 L36 54 L26 95 L14 92 L25 33 Z";
  const COAT  = "M38 24 L49 19 L71 19 L82 24 L95 33 L106 92 L94 95 L84 54 L87 113 L33 113 L36 54 L26 95 L14 92 L25 33 Z";

  const CUFFS_LONG = (P) =>
    `<path d="M16 90 L28 93 L29.6 86 L17.4 83 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
    `<path d="M104 90 L92 93 L90.4 86 L102.6 83 Z" fill="${P.shade}" ${o(P, 1.6)}/>`;
  const CUFFS_JACKET = (P) =>
    `<path d="M14 92 L26 95 L27.6 88 L15.4 85 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
    `<path d="M106 92 L94 95 L92.4 88 L104.6 85 Z" fill="${P.shade}" ${o(P, 1.6)}/>`;
  const SLEEVE_SEAMS = (P) => `<path d="M82 24 Q84 40 84 54 M38 24 Q36 40 36 54" ${detail(P, 1.3)}/>`;
  const HEM_BAND = (P, y = 96, h = 8, x1 = 38, x2 = 82) =>
    `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="${h}" fill="${P.shade}" ${o(P, 1.6)}/>`;
  const RIBS = (P, x1, x2, y1, y2, step = 3.5) => {
    let d = "";
    for (let x = x1 + step; x < x2; x += step) d += `M${x.toFixed(1)} ${y1} L${x.toFixed(1)} ${y2} `;
    return `<path d="${d}" ${detail(P, 0.9)} opacity="0.45"/>`;
  };
  const buttons = (P, x, ys, r = 1.7) => ys.map((y) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${P.line}" opacity="0.85"/>`).join("");

  function clipped(id, path, inner) {
    return `<clipPath id="${id}"><path d="${path}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
  }

  function checkPattern(P, id, path) {
    let bands = "";
    for (let x = 6; x < 120; x += 14) bands += `<rect x="${x}" y="0" width="6" height="120" fill="${P.deep}" opacity="0.38"/>`;
    for (let y = 8; y < 120; y += 14) bands += `<rect x="0" y="${y}" width="120" height="6" fill="${P.deep}" opacity="0.38"/>`;
    for (let x = 12; x < 120; x += 14) bands += `<rect x="${x}" y="0" width="1.2" height="120" fill="${P.hi}" opacity="0.55"/>`;
    return clipped(id, path, bands);
  }

  // ── Garments ─────────────────────────────────────────────────────────────
  const ART = {
    // Tops
    tee(P) {
      return `<path d="${TEE}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M50 18 Q60 30 70 18" ${detail(P, 2.4)}/>` +
        `<path d="M97 34.5 L88.6 47 M23 34.5 L31.4 47" ${detail(P, 1.2)}/>`;
    },
    longsleeve(P) {
      return `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M50 18 Q60 30 70 18" ${detail(P, 2.4)}/>` +
        `<path d="M17.4 83 L29.6 86 M102.6 83 L90.4 86" ${detail(P, 1.3)}/>` +
        `<path d="M38 99 L82 99" ${detail(P, 1.1)}/>`;
    },
    shirt(P, opt) {
      const pattern = opt.pattern === "check" ? checkPattern(P, opt.id, LONG) : "";
      return `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` + pattern +
        `<path d="${LONG}" fill="none" ${o(P)}/>` +
        `<path d="M60 30 L60 104" ${detail(P, 1.3)}/>` +
        buttons(P, 63, [40, 54, 68, 82, 96]) +
        `<path d="M50 18 L45 28 L58 34 L60 24 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M70 18 L75 28 L62 34 L60 24 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M17.4 83 L29.6 86 M102.6 83 L90.4 86" ${detail(P, 1.4)}/>`;
    },
    polo(P) {
      return `<path d="${TEE}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M56.5 22 L63.5 22 L63.5 40 L56.5 40 Z" fill="${P.shade}" ${o(P, 1.4)}/>` +
        buttons(P, 60, [28, 35], 1.5) +
        `<path d="M50 18 L45 26 L57 29 L60 21 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M70 18 L75 26 L63 29 L60 21 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M97 34.5 L88.6 47 M23 34.5 L31.4 47" ${detail(P, 1.6)}/>`;
    },
    sweatshirt(P) {
      return `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M50 18 Q60 29 70 18" fill="none" stroke="${P.shade}" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M48 17 Q60 33 72 17" ${detail(P, 1.2)}/>` +
        HEM_BAND(P) + CUFFS_LONG(P) + RIBS(P, 38, 82, 96, 104);
    },
    sweater(P) {
      const cables = [50, 70].map((x) =>
        `<path d="M${x} 32 q4 5 0 10 q-4 5 0 10 q4 5 0 10 q-4 5 0 10 q4 5 0 10 q-4 5 0 10" fill="none" stroke="${P.deep}" stroke-width="2" opacity="0.7"/>`).join("");
      return `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` + cables +
        `<path d="M60 34 L60 92" fill="none" stroke="${P.deep}" stroke-width="1.2" opacity="0.4" stroke-dasharray="3 2"/>` +
        `<path d="M50 18 Q60 29 70 18" fill="none" stroke="${P.shade}" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M48 17 Q60 33 72 17" ${detail(P, 1.2)}/>` +
        HEM_BAND(P) + CUFFS_LONG(P) + RIBS(P, 38, 82, 96, 104, 3);
    },
    turtleneck(P) {
      return `<rect x="49" y="6" width="22" height="18" rx="4" fill="${P.shade}" ${o(P, 1.8)}/>` +
        RIBS(P, 49, 71, 7, 23, 3) +
        `<path d="${TURTLE}" fill="${P.fill}" ${o(P)}/>` +
        `<rect x="48" y="14" width="24" height="8" rx="3" fill="${P.shade}" ${o(P, 1.6)}/>` +
        RIBS(P, 38, 82, 30, 92, 4) +
        HEM_BAND(P) + CUFFS_LONG(P);
    },
    hoodie(P) {
      return `<path d="M44 27 Q40 5 60 5 Q80 5 76 27 Z" fill="${P.shade}" ${o(P)}/>` +
        `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M48 19 Q60 38 72 19 Q60 27 48 19 Z" fill="${P.deep}" ${o(P, 1.6)}/>` +
        `<path d="M55.5 28 L54.5 46 M64.5 28 L65.5 46" fill="none" stroke="${P.hi}" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M45 72 L75 72 L80 90 L40 90 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        HEM_BAND(P) + CUFFS_LONG(P);
    },
    fleece(P) {
      return `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M48 13 L72 13 L73 25 L47 25 Z" fill="${P.shade}" ${o(P, 1.8)}/>` +
        `<path d="M60 13 L60 54" fill="none" stroke="${P.line}" stroke-width="2.2"/>` +
        `<rect x="57.5" y="50" width="5" height="8" rx="1.5" fill="${P.hi}" ${o(P, 1.2)}/>` +
        `<path d="M66 64 L76 64 L76 72 L66 72" ${detail(P, 1.2)}/>` +
        HEM_BAND(P) + CUFFS_LONG(P);
    },
    cardigan(P) {
      return `<path d="${LONG}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M50 18 L60 52 L70 18" fill="none" stroke="${P.shade}" stroke-width="5" stroke-linejoin="round"/>` +
        `<path d="M49 17 L60 52 L71 17 M60 52 L60 104" ${detail(P, 1.4)}/>` +
        buttons(P, 63.5, [60, 72, 84, 96], 2) +
        `<rect x="42" y="78" width="12" height="13" rx="1.5" fill="${P.shade}" ${o(P, 1.4)}/>` +
        `<rect x="66" y="78" width="12" height="13" rx="1.5" fill="${P.shade}" ${o(P, 1.4)}/>` +
        HEM_BAND(P) + CUFFS_LONG(P) + RIBS(P, 38, 82, 96, 104, 3);
    },

    // Bottoms
    jeans(P) {
      const s = "#d9a441";
      return `<path d="M38 14 L82 14 L87 106 L65 106 L60 46 L55 106 L33 106 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M38 14 L82 14 L82.4 22 L37.6 22 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<path d="M41 22 Q46 31 52 22 M79 22 Q74 31 68 22" ${detail(P, 1.4)}/>` +
        `<path d="M64 22 L64 38 Q64 43 60 45" ${stitch(s)}/>` +
        `<path d="M42.5 23 Q46 29.5 50.5 23 M77.5 23 Q74 29.5 69.5 23 M34 100 L55.4 100 M65 100 L86.4 100" ${stitch(s)}/>` +
        `<circle cx="60" cy="18" r="1.8" fill="#c9a24a"/>` +
        `<path d="M44 14 L44 22 M76 14 L76 22" ${detail(P, 1.6)}/>`;
    },
    trousers(P) {
      return `<path d="M38 14 L82 14 L85 106 L65 106 L60 44 L55 106 L35 106 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M38 14 L82 14 L82.3 22 L37.7 22 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<path d="M42 22 L46 36 M78 22 L74 36" ${detail(P, 1.4)}/>` +
        `<path d="M47 24 L45 104 M73 24 L75 104" ${detail(P, 1.1)} opacity="0.4"/>` +
        `<path d="M60 22 L60 40" ${detail(P, 1.2)}/>` +
        `<circle cx="60" cy="18" r="1.6" fill="${P.line}"/>` +
        `<path d="M45 14 L45 22 M75 14 L75 22" ${detail(P, 1.6)}/>`;
    },
    shorts(P) {
      return `<path d="M36 26 L84 26 L89 76 L64 79 L60 54 L56 79 L31 76 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M36 26 L84 26 L84.5 34 L35.5 34 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<path d="M40 34 L44 46 M80 34 L76 46 M60 34 L60 50" ${detail(P, 1.3)}/>` +
        `<path d="M31.6 70 L56.6 72.6 M63.4 72.6 L88.4 70" ${detail(P, 1.2)}/>` +
        `<path d="M43 26 L43 34 M77 26 L77 34" ${detail(P, 1.6)}/>`;
    },
    joggers(P) {
      return `<path d="M38 14 L82 14 L86 92 L84 106 L66 106 L64 92 L60 44 L56 92 L54 106 L36 106 L34 92 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M38 14 L82 14 L82.4 24 L37.6 24 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        RIBS(P, 38, 82, 14, 24, 3) +
        `<path d="M58 24 Q56 32 53 34 M62 24 Q64 32 67 34" fill="none" stroke="${P.hi}" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M34 94 L56 94 L54 106 L36 106 Z M64 94 L86 94 L84 106 L66 106 Z" fill="${P.shade}" ${o(P, 1.5)}/>` +
        `<path d="M42 26 Q46 34 44 40 M78 26 Q74 34 76 40" ${detail(P, 1.2)}/>`;
    },

    // Outerwear
    shell(P) {
      return `<path d="M43 27 Q40 3 60 3 Q80 3 77 27 Z" fill="${P.shade}" ${o(P)}/>` +
        `<path d="${JACKET}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M48 20 Q60 33 72 20 Q60 12 48 20 Z" fill="${P.deep}" ${o(P, 1.6)}/>` +
        SLEEVE_SEAMS(P) +
        `<path d="M60 26 L60 106" fill="none" stroke="${P.line}" stroke-width="2.4"/>` +
        `<path d="M66 46 L77 42" fill="none" stroke="${P.line}" stroke-width="1.8" stroke-linecap="round"/>` +
        `<circle cx="39" cy="102" r="1.8" fill="${P.hi}"/><circle cx="81" cy="102" r="1.8" fill="${P.hi}"/>` +
        CUFFS_JACKET(P);
    },
    windbreaker(P, opt) {
      return `<path d="M43 27 Q40 4 60 4 Q80 4 77 27 Z" fill="${P.shade}" ${o(P)}/>` +
        `<path d="${JACKET}" fill="${P.fill}" ${o(P)}/>` +
        clipped(opt.id, JACKET, `<rect x="0" y="40" width="120" height="14" fill="${P.hi}"/>`) +
        `<path d="${JACKET}" fill="none" ${o(P)}/>` +
        `<path d="M48 20 Q60 33 72 20 Q60 12 48 20 Z" fill="${P.deep}" ${o(P, 1.6)}/>` +
        `<path d="M60 26 L60 58" fill="none" stroke="${P.line}" stroke-width="2.2"/>` +
        `<path d="M44 78 L44 92 M76 78 L76 92" ${detail(P, 1.4)}/>` +
        CUFFS_JACKET(P);
    },
    puffer(P) {
      const bands = [38, 54, 70, 86].map((y) => `M36 ${y} Q60 ${y + 5} 84 ${y}`).join(" ");
      const sleeves = "M23 48 L35 52 M20 64 L33 68 M17 80 L30 84 M97 48 L85 52 M100 64 L87 68 M103 80 L90 84";
      return `<path d="${JACKET}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="${bands}" ${detail(P, 1.4)}/>` +
        `<path d="${sleeves}" ${detail(P, 1.3)}/>` +
        `<path d="M47 11 L73 11 L73 23 L47 23 Z" fill="${P.shade}" ${o(P, 1.8)}/>` +
        `<path d="M60 11 L60 106" fill="none" stroke="${P.line}" stroke-width="2.2"/>` +
        CUFFS_JACKET(P);
    },
    trench(P) {
      return `<path d="${COAT}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M49 19 L43 31 L55 48 L60 38 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M71 19 L77 31 L65 48 L60 38 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M60 38 L60 113" ${detail(P, 1.3)}/>` +
        `<path d="M66 24 L80 32 L80 44" ${detail(P, 1.3)}/>` +
        buttons(P, 53, [56, 68], 2.2) + buttons(P, 67, [56, 68], 2.2) +
        `<path d="M34.6 76 L85.4 76 L85.8 84 L34.2 84 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<rect x="55" y="74" width="10" height="12" rx="1.5" fill="none" stroke="${P.line}" stroke-width="2"/>` +
        SLEEVE_SEAMS(P) + CUFFS_JACKET(P);
    },
    overcoat(P) {
      return `<path d="${COAT}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M49 19 L45 29 L49 32 L57 52 L60 40 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M71 19 L75 29 L71 32 L63 52 L60 40 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M60 40 L60 113" ${detail(P, 1.3)}/>` +
        buttons(P, 63, [60, 74, 88], 2.2) +
        `<path d="M40 84 L52 83 M68 83 L80 84 M68 44 L77 44" ${detail(P, 1.5)}/>` +
        SLEEVE_SEAMS(P) + CUFFS_JACKET(P);
    },
    parka(P) {
      return `<path d="M42 28 Q38 1 60 1 Q82 1 78 28 Z" fill="${P.shade}" ${o(P)}/>` +
        `<path d="${COAT}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M47 21 Q60 33 73 21 Q60 10 47 21 Z" fill="${P.deep}"/>` +
        `<path d="M46 22 Q60 6 74 22" fill="none" stroke="#ece6da" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 2.4"/>` +
        `<path d="M60 28 L60 113" fill="none" stroke="${P.line}" stroke-width="2.4"/>` +
        `<path d="M42 38 L56 38 L56 48 L42 48 Z M64 38 L78 38 L78 48 L64 48 Z" fill="${P.shade}" ${o(P, 1.4)}/>` +
        `<path d="M40 82 L56 82 L56 98 L40 98 Z M64 82 L80 82 L80 98 L64 98 Z" fill="${P.shade}" ${o(P, 1.4)}/>` +
        `<path d="M36 66 Q60 70 84 66" ${detail(P, 1.3)}/>` +
        CUFFS_JACKET(P);
    },
    denimjacket(P) {
      const s = "#d9a441";
      return `<path d="${CROPPED}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M36 88 L84 88 L84 96 L36 96 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<path d="M49 19 L44 29 L57 33 L60 24 Z M71 19 L76 29 L63 33 L60 24 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M60 28 L60 96" ${detail(P, 1.3)}/>` +
        buttons(P, 63, [38, 52, 66, 80], 2) +
        `<path d="M42 38 L55 38 L55 50 L42 50 Z M65 38 L78 38 L78 50 L65 50 Z" fill="${P.fill}" ${o(P, 1.5)}/>` +
        `<path d="M42 38 L55 38 L55 43 L48.5 46 L42 43 Z M65 38 L78 38 L78 43 L71.5 46 L65 43 Z" fill="${P.shade}" ${o(P, 1.4)}/>` +
        `<path d="M46 54 L46 86 M74 54 L74 86 M43 39.5 L54 39.5 M66 39.5 L77 39.5" ${stitch(s)}/>` +
        SLEEVE_SEAMS(P) + CUFFS_JACKET(P);
    },
    bomber(P) {
      return `<path d="${CROPPED}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M36 86 L84 86 L84 96 L36 96 Z" fill="${P.deep}" ${o(P, 1.6)}/>` +
        `<path d="M36 89.5 L84 89.5 M36 92.5 L84 92.5" fill="none" stroke="${P.hi}" stroke-width="1"/>` +
        `<path d="M49 19 Q60 28 71 19" fill="none" stroke="${P.deep}" stroke-width="6" stroke-linecap="round"/>` +
        `<path d="M60 25 L60 96" fill="none" stroke="${P.line}" stroke-width="2.2"/>` +
        `<rect x="22" y="44" width="9" height="11" rx="1.5" transform="rotate(12 26.5 49.5)" fill="${P.shade}" ${o(P, 1.3)}/>` +
        `<path d="M44 62 L46 76 M76 62 L74 76" ${detail(P, 1.5)}/>` +
        `<path d="M14 92 L26 95 L27.6 88 L15.4 85 Z M106 92 L94 95 L92.4 88 L104.6 85 Z" fill="${P.deep}" ${o(P, 1.6)}/>`;
    },
    overshirt(P) {
      return `<path d="${JACKET}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M49 19 L44 29 L57 34 L60 24 Z M71 19 L76 29 L63 34 L60 24 Z" fill="${P.shade}" ${o(P, 1.7)}/>` +
        `<path d="M60 30 L60 106" ${detail(P, 1.3)}/>` +
        buttons(P, 63, [42, 56, 70, 84, 98], 2) +
        `<path d="M41 40 L55 40 L55 54 L41 54 Z M65 40 L79 40 L79 54 L65 54 Z" fill="${P.fill}" ${o(P, 1.5)}/>` +
        `<path d="M41 40 L55 40 L55 45 L41 45 Z M65 40 L79 40 L79 45 L65 45 Z" fill="${P.shade}" ${o(P, 1.4)}/>` +
        SLEEVE_SEAMS(P) + CUFFS_JACKET(P);
    },

    // Footwear (side view, toe to the right)
    sneaker(P) {
      const sole = luminance(P.fill) > 0.6 ? "#d8d2c6" : "#f1eee7";
      return `<path d="M16 80 Q17 66 30 63 L50 60 Q58 50 70 54 L94 70 Q106 74 106 82 L106 86 L16 86 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M14 86 L108 86 L108 92 Q108 96 104 96 L18 96 Q14 96 14 92 Z" fill="${sole}" ${o(P, 1.8)}/>` +
        `<path d="M16 80 L19 64 Q24 62 30 63" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<path d="M88 67 Q99 72 106 82" ${detail(P, 1.4)}/>` +
        `<path d="M54 60 L59 65 M60 58 L65 63 M66 57 L71 62 M72 58 L77 63" fill="none" stroke="${P.line}" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M38 80 Q60 70 84 76" fill="none" stroke="${P.shade}" stroke-width="3.5" stroke-linecap="round"/>`;
    },
    runner(P) {
      return `<path d="M18 78 Q19 66 32 63 L50 60 Q58 50 70 54 L96 70 Q108 74 108 82 L108 84 L18 84 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M14 84 L110 84 L110 90 Q110 98 102 98 L22 98 Q14 98 14 92 Z" fill="#f4f2ec" ${o(P, 1.8)}/>` +
        `<path d="M16 90 L108 90" fill="none" stroke="${P.shade}" stroke-width="2.6"/>` +
        `<path d="M30 78 Q56 62 92 72" fill="none" stroke="#f4f2ec" stroke-width="3" stroke-linecap="round"/>` +
        `<path d="M54 60 L59 65 M60 58 L65 63 M66 57 L71 62" fill="none" stroke="${P.line}" stroke-width="1.6" stroke-linecap="round"/>` +
        [36, 44, 80, 88].map((x) => `<circle cx="${x}" cy="70" r="1" fill="${P.deep}"/>`).join("");
    },
    boot(P) {
      const notches = [26, 38, 50, 62, 74, 86, 98].map((x) => `<rect x="${x}" y="96" width="6" height="3" fill="#2b2826"/>`).join("");
      return `<path d="M26 24 L54 24 L56 60 L86 68 Q104 72 104 86 L104 90 L24 90 Q22 60 26 24 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M26 24 L54 24 L54.4 31 L25.5 31 Z" fill="${P.shade}" ${o(P, 1.6)}/>` +
        `<path d="M84 68 Q100 72 104 86 M28 76 L60 76" ${detail(P, 1.4)}/>` +
        `<path d="M20 90 L108 90 L108 96 L20 96 Z" fill="#3a3632" ${o(P, 1.6)}/>` + notches +
        [36, 44, 52, 60].map((y, i) => `<circle cx="${55 + i * 0.7}" cy="${y}" r="1.8" fill="#c9a24a"/>`).join("") +
        `<path d="M48 34 L55.7 42 M48 42 L55 34 M48.5 50 L57 58 M48.5 58 L56.4 50" fill="none" stroke="#e7d9b8" stroke-width="1.6" stroke-linecap="round"/>`;
    },
    chelsea(P) {
      return `<path d="M30 23 Q28 12 33.5 12 Q38 12 37 23" fill="none" stroke="${P.line}" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M30 22 L54 22 L56 62 L86 70 Q102 74 104 86 L104 90 L26 90 Q26 60 30 22 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M40 24 L52 24 L48 60 L44 60 Z" fill="${P.deep}" ${o(P, 1.4)}/>` +
        `<path d="M42.5 28 L45.5 58 M46 26 L46.5 58 M49.5 28 L47 58" fill="none" stroke="${P.hi}" stroke-width="0.8" opacity="0.6"/>` +
        `<path d="M24 90 L108 90 L108 96 L24 96 Z" fill="#2a2622" ${o(P, 1.6)}/>` +
        `<path d="M24 90 L42 90 L42 99 L26 99 Z" fill="#2a2622" ${o(P, 1.6)}/>` +
        `<path d="M84 70 Q98 74 103 84" ${detail(P, 1.3)}/>`;
    },
    slipon(P) {
      return `<path d="M16 80 Q20 66 38 66 L72 64 Q98 66 106 80 L106 86 L16 86 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M27 69 Q45 59 66 65 Q45 67 27 69 Z" fill="#141414" opacity="0.7"/>` +
        `<path d="M66 65 L70 72 L74 65" fill="${P.deep}" ${o(P, 1.2)}/>` +
        `<path d="M14 86 L108 86 L108 94 Q108 96 106 96 L16 96 Q14 96 14 94 Z" fill="#f2efe8" ${o(P, 1.8)}/>` +
        `<path d="M14 90 L108 90" fill="none" stroke="${P.line}" stroke-width="1" opacity="0.6"/>`;
    },
    sandal(P) {
      return `<path d="M14 88 Q14 82 22 82 L100 82 Q108 82 108 88 L108 92 L14 92 Z" fill="${mix(P.fill, 0.35)}" ${o(P, 1.8)}/>` +
        `<path d="M14 92 L108 92 L108 97 L14 97 Z" fill="#3a2c22" ${o(P, 1.6)}/>` +
        `<path d="M28 82 Q40 56 56 82 L49 82 Q40 66 35 82 Z" fill="${P.fill}" ${o(P, 1.8)}/>` +
        `<path d="M62 82 Q76 58 92 82 L85 82 Q76 68 69 82 Z" fill="${P.fill}" ${o(P, 1.8)}/>` +
        `<rect x="36" y="64" width="6" height="6" rx="1" fill="none" stroke="#c9a24a" stroke-width="1.8"/>`;
    },
    loafer(P) {
      return `<path d="M16 78 Q20 66 36 66 L72 63 Q100 66 106 80 L106 86 L16 86 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M62 66 Q86 63 98 74" ${stitch(P.hi)}/>` +
        `<path d="M50 66 L74 64 L76 72 L52 74 Z" fill="${P.shade}" ${o(P, 1.5)}/>` +
        `<path d="M58 68.5 L67 68" fill="none" stroke="${P.line}" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M30 86 L108 86 L108 91 L30 91 Z" fill="#2a1f18" ${o(P, 1.4)}/>` +
        `<path d="M16 86 L32 86 L32 95 L18 95 Z" fill="#2a1f18" ${o(P, 1.6)}/>`;
    },

    // Accessories
    umbrella(P) {
      const ribs = [14, 37, 60, 83, 106].map((x) => `M60 16 Q${(60 + x) / 2} 30 ${x} 62`).join(" ");
      return `<path d="M14 62 Q14 16 60 16 Q106 16 106 62 Q94 54 83 62 Q72 54 60 62 Q48 54 37 62 Q26 54 14 62 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="${ribs}" ${detail(P, 1.2)}/>` +
        `<path d="M60 16 L60 8" fill="none" stroke="${P.line}" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M60 62 L60 100" fill="none" stroke="#7a7a7a" stroke-width="3"/>` +
        `<path d="M60 100 Q60 111 52 111 Q45 111 45 104" fill="none" stroke="#2b2b2b" stroke-width="4.5" stroke-linecap="round"/>`;
    },
    sunglasses(P, opt) {
      const lens = "M18 52 Q18 44 28 44 L50 44 Q56 44 55 52 L53 63 Q51 74 38 74 L31 74 Q18 74 18 62 Z";
      const right = "M102 52 Q102 44 92 44 L70 44 Q64 44 65 52 L67 63 Q69 74 82 74 L89 74 Q102 74 102 62 Z";
      const spots = /tortoise/i.test(opt.label || "")
        ? [[24, 46], [44, 45], [76, 45], [96, 47], [20, 66], [100, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${P.hi}"/>`).join("")
        : "";
      return `<path d="M18 50 L6 47 M102 50 L114 47" fill="none" stroke="${P.fill}" stroke-width="4" stroke-linecap="round"/>` +
        `<path d="${lens}" fill="#1e3a2e"/><path d="${right}" fill="#1e3a2e"/>` +
        `<path d="M24 52 L36 48 M76 52 L88 48" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.35"/>` +
        `<path d="${lens}" fill="none" stroke="${P.fill}" stroke-width="4.5" stroke-linejoin="round"/>` +
        `<path d="${right}" fill="none" stroke="${P.fill}" stroke-width="4.5" stroke-linejoin="round"/>` +
        `<path d="M55 50 Q60 45 65 50" fill="none" stroke="${P.fill}" stroke-width="4" stroke-linecap="round"/>` + spots;
    },
    cap(P) {
      return `<path d="M22 76 Q22 34 60 34 Q98 34 98 76 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M60 34 L60 76 M60 34 Q40 48 40 76 M60 34 Q80 48 80 76" ${detail(P, 1.3)}/>` +
        `<path d="M58 72 Q96 64 114 80 Q96 90 58 80 Z" fill="${P.shade}" ${o(P)}/>` +
        `<circle cx="60" cy="34" r="3.2" fill="${P.shade}" ${o(P, 1.4)}/>` +
        `<circle cx="46" cy="50" r="1.2" fill="${P.line}"/><circle cx="74" cy="50" r="1.2" fill="${P.line}"/>`;
    },
    buckethat(P) {
      return `<path d="M36 70 L40 36 Q60 28 80 36 L84 70 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M16 82 Q60 60 104 82 Q108 90 98 92 Q60 82 22 92 Q12 90 16 82 Z" fill="${P.shade}" ${o(P)}/>` +
        `<path d="M37 62 L83 62 L84 70 L36 70 Z" fill="${P.deep}" ${o(P, 1.4)}/>` +
        `<path d="M22 86 Q60 70 98 86" ${stitch(P.hi)}/>` +
        `<path d="M40 44 Q60 38 80 44" ${detail(P, 1.2)}/>`;
    },
    beanie(P) {
      return `<path d="M28 74 Q28 24 60 24 Q92 24 92 74 Z" fill="${P.fill}" ${o(P)}/>` +
        RIBS(P, 28, 92, 34, 72, 4.5) +
        `<path d="M24 68 L96 68 L96 92 Q96 96 92 96 L28 96 Q24 96 24 92 Z" fill="${P.shade}" ${o(P)}/>` +
        RIBS(P, 24, 96, 70, 94, 4) +
        `<rect x="53" y="76" width="14" height="9" rx="1.5" fill="${P.deep}" ${o(P, 1.2)}/>`;
    },
    scarf(P) {
      return `<path d="M48 50 L62 54 L58 100 L44 98 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M30 30 Q60 52 90 30 L93 42 Q60 68 27 42 Z" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M62 52 L76 52 L80 106 L64 106 Z" fill="${P.shade}" ${o(P)}/>` +
        `<path d="M63 92 L79 92 M63.5 97 L79.4 97 M45.6 86 L59 88 M45.2 90 L58.6 92" fill="none" stroke="${P.hi}" stroke-width="2"/>` +
        `<path d="M66 106 L66 112 M70 106 L70 112 M74 106 L74 112 M78 106 L78 112 M46 98 L45 104 M50 99 L49 105 M54 99.5 L53 105.5" fill="none" stroke="${P.line}" stroke-width="1.4" stroke-linecap="round"/>`;
    },
    gloves(P) {
      const glove = "M40 104 L40 70 Q40 62 46 60 L46 34 Q46 30 50 30 Q54 30 54 34 L54.5 56 L56 27 Q56 23 60 23 Q64 23 64 27 L63.5 56 L66 31 Q66 27 70 27 Q74 27 74 31 L72 60 L76 45 Q77 41 81 42 Q84 43 83 47 L78 74 Q76 84 72 90 L72 104 Z";
      const thumb = "M41 76 Q30 68 27 61 Q26 56 31 57 Q38 61 45 67";
      return `<g transform="translate(-14 6)" opacity="0.9"><path d="${glove}" fill="${P.shade}" ${o(P)}/><path d="${thumb}" fill="${P.shade}" ${o(P)}/></g>` +
        `<g transform="translate(8 0)"><path d="${glove}" fill="${P.fill}" ${o(P)}/><path d="${thumb}" fill="${P.fill}" ${o(P)}/>` +
        `<path d="M40 94 L72 94 L72 104 L40 104 Z" fill="${P.deep}" ${o(P, 1.5)}/>` +
        `<path d="M50 62 L50 80 M58 60 L58 82 M66 62 L66 80" ${detail(P, 1)} opacity="0.4"/></g>`;
    }
  };

  /** The SVG markup for one garment. Unknown art falls back to a tee. */
  function svg(art, hex, opts) {
    const opt = Object.assign({ label: "", pattern: null }, opts || {});
    opt.id = `oa${++_uid}`;
    const draw = ART[art] || ART.tee;
    const P = palette(hex);
    const label = String(opt.label || art || "").replace(/[<>&"]/g, "");
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">` +
      `<ellipse cx="60" cy="114" rx="36" ry="3.5" fill="#000" opacity="0.12"/>` +
      draw(P, opt) +
      `</svg>`;
  }

  return { svg, arts: Object.keys(ART), _palette: palette };
})();

if (typeof window !== "undefined") window.OutfitArt = OutfitArt;
if (typeof module !== "undefined" && module.exports) module.exports = OutfitArt;
