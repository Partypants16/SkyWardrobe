/**
 * WardrobeCatalog — every garment SkyWardrobe can suggest.
 *
 * This is the single source of truth for the wardrobe. The server seeds its
 * SQLite database from it (db.js), and the same file can be loaded on-device
 * later (the Android build has no server).
 *
 * Fields
 *   id           stable key (never reuse one for a different garment)
 *   category     top | bottom | outerwear | footwear | accessory
 *   layer        tops only: "base" (worn next to skin) or "mid" (worn over a base)
 *   minFeels /   the "feels like" temperature band (°C) the garment is comfortable in
 *   maxFeels
 *   waterproof   0 = no, 1 = shrugs off a shower, 2 = properly waterproof
 *   rainSensitive  true if rain ruins it (suede, canvas)
 *   windproof    true if it blocks wind
 *   breathable   true for fabrics that help on hot, muggy days (linen, mesh)
 *   styles       which looks it suits: everyday | smart | active
 *   need         accessories only: the weather need it answers
 *                (rain | sun | sun-head | cold-head | cold-neck | cold-hands)
 *   color / hex  colour name and its drawing colour
 *   tone         "neutral" or "accent" (one accent per outfit reads best)
 *   art          which drawing to use (components/outfit-art.js)
 *   pattern      optional drawing pattern ("check")
 *   photo        optional image URL; when set it is shown instead of the drawing
 *
 * Bump CATALOG_VERSION whenever the list changes, so the server re-seeds its
 * database on the next start.
 */
const WardrobeCatalog = (function () {
  const CATALOG_VERSION = 2;

  const items = [
    // ── Tops: base layers ────────────────────────────────────────────────────
    { id: "tee-white", name: "Classic Cotton T-Shirt", category: "top", layer: "base",
      minFeels: 18, maxFeels: 40, styles: ["everyday", "active"], color: "White", hex: "#f2f1ec", tone: "neutral", art: "tee",
      description: "Short sleeve organic cotton jersey t-shirt in white. Rib knit crewneck collar." },
    { id: "tee-black", name: "Heavyweight Pocket Tee", category: "top", layer: "base",
      minFeels: 18, maxFeels: 38, styles: ["everyday"], color: "Black", hex: "#2a2a2e", tone: "neutral", art: "tee",
      description: "Boxy heavyweight cotton tee in black with a patch pocket at the chest." },
    { id: "tee-training", name: "Quick-Dry Training Tee", category: "top", layer: "base",
      minFeels: 16, maxFeels: 40, breathable: true, styles: ["active"], color: "Slate blue", hex: "#4a6fa5", tone: "accent", art: "tee",
      description: "Lightweight recycled-polyester tee in slate blue. Wicks sweat and dries fast." },
    { id: "polo-navy", name: "Piqué Polo Shirt", category: "top", layer: "base",
      minFeels: 18, maxFeels: 32, styles: ["smart", "everyday"], color: "Navy", hex: "#26344f", tone: "neutral", art: "polo",
      description: "Cotton piqué polo in navy. Two-button placket and ribbed collar." },
    { id: "linen-shirt", name: "Linen Button-Up Shirt", category: "top", layer: "base",
      minFeels: 21, maxFeels: 38, breathable: true, styles: ["smart", "everyday"], color: "Off-white", hex: "#efe8da", tone: "neutral", art: "shirt",
      description: "Italian linen shirt in off-white. Spread collar. Lightweight and highly breathable; roll the sleeves." },
    { id: "oxford-shirt", name: "Oxford Button-Down Shirt", category: "top", layer: "base",
      minFeels: 10, maxFeels: 24, styles: ["smart"], color: "Pale blue", hex: "#a9c3e2", tone: "neutral", art: "shirt",
      description: "Long sleeve cotton Oxford shirt in pale blue. Button-down collar." },
    { id: "waffle-longsleeve", name: "Waffle-Knit Long Sleeve Tee", category: "top", layer: "base",
      minFeels: 9, maxFeels: 20, styles: ["everyday"], color: "Oatmeal", hex: "#d8c9ac", tone: "neutral", art: "longsleeve",
      description: "Long sleeve waffle-knit cotton tee in oatmeal. Soft, slightly textured, good under a jumper." },
    { id: "merino-base", name: "Merino Long Sleeve Base Layer", category: "top", layer: "base",
      minFeels: -10, maxFeels: 14, styles: ["active", "everyday"], color: "Charcoal", hex: "#3c4047", tone: "neutral", art: "longsleeve",
      description: "Fine merino wool long sleeve in charcoal. Warm, breathable, doesn't hold smells." },
    { id: "flannel-shirt", name: "Brushed Flannel Shirt", category: "top", layer: "base",
      minFeels: 3, maxFeels: 16, styles: ["everyday"], color: "Burgundy check", hex: "#7c2f3b", tone: "accent", art: "shirt", pattern: "check",
      description: "Brushed cotton flannel shirt in a burgundy check. Warm enough to wear open over a tee." },

    // ── Tops: mid layers ─────────────────────────────────────────────────────
    { id: "sweatshirt-grey", name: "French Terry Sweatshirt", category: "top", layer: "mid",
      minFeels: 8, maxFeels: 18, styles: ["everyday"], color: "Heather grey", hex: "#9b9da2", tone: "neutral", art: "sweatshirt",
      description: "French terry sweatshirt in heather grey. Rib knit collar, cuffs and hem. Relaxed fit." },
    { id: "hoodie-navy", name: "Heavyweight Loopback Hoodie", category: "top", layer: "mid",
      minFeels: 4, maxFeels: 16, styles: ["everyday", "active"], color: "Navy", hex: "#27334e", tone: "neutral", art: "hoodie",
      description: "Loopback cotton hoodie in navy. Drawstring hood, kangaroo pocket, rib cuffs and hem." },
    { id: "jumper-green", name: "Merino Crew-Neck Jumper", category: "top", layer: "mid",
      minFeels: 4, maxFeels: 16, styles: ["smart", "everyday"], color: "Forest green", hex: "#2f5d47", tone: "accent", art: "sweater",
      description: "Fine-gauge merino jumper in forest green. Looks sharp over a collared shirt." },
    { id: "turtleneck-black", name: "Rib Knit Turtleneck", category: "top", layer: "mid",
      minFeels: -10, maxFeels: 11, styles: ["smart"], color: "Black", hex: "#222226", tone: "neutral", art: "turtleneck",
      description: "Rib knit wool-blend turtleneck in black. Rolled collar. Built for heat retention." },
    { id: "fleece-olive", name: "Quarter-Zip Fleece", category: "top", layer: "mid",
      minFeels: -2, maxFeels: 14, styles: ["active", "everyday"], color: "Olive", hex: "#6a6d3f", tone: "accent", art: "fleece",
      description: "Polar fleece pullover in olive. Quarter zip and stand collar. Warm and light." },
    { id: "cardigan-camel", name: "Chunky Knit Cardigan", category: "top", layer: "mid",
      minFeels: 2, maxFeels: 14, styles: ["smart", "everyday"], color: "Camel", hex: "#b88d5b", tone: "neutral", art: "cardigan",
      description: "Chunky wool-blend cardigan in camel. Horn buttons and two patch pockets." },

    // ── Bottoms ──────────────────────────────────────────────────────────────
    { id: "jeans-indigo", name: "Slim-Fit Denim Jeans", category: "bottom",
      minFeels: 2, maxFeels: 25, styles: ["everyday", "smart"], color: "Indigo", hex: "#2f4a73", tone: "neutral", art: "jeans",
      description: "Slim-fit stretch denim jeans in indigo. Mid-rise, five-pocket styling." },
    { id: "jeans-black", name: "Straight-Leg Black Jeans", category: "bottom",
      minFeels: 0, maxFeels: 25, styles: ["everyday", "smart"], color: "Black", hex: "#29292d", tone: "neutral", art: "jeans",
      description: "Straight-leg rigid denim in washed black. Goes with everything." },
    { id: "chinos-stone", name: "Stretch Chinos", category: "bottom",
      minFeels: 8, maxFeels: 28, styles: ["smart", "everyday"], color: "Stone", hex: "#c9b996", tone: "neutral", art: "trousers",
      description: "Slim stretch-cotton chinos in stone. Smart enough for most places." },
    { id: "linen-trousers", name: "Linen-Blend Trousers", category: "bottom",
      minFeels: 20, maxFeels: 38, breathable: true, styles: ["smart", "everyday"], color: "Beige", hex: "#d9caa9", tone: "neutral", art: "trousers",
      description: "Relaxed linen and cotton-blend trousers in beige. Partial elasticated waist. Cool in the heat." },
    { id: "wool-trousers", name: "Wool Flannel Trousers", category: "bottom",
      minFeels: -6, maxFeels: 14, styles: ["smart"], color: "Charcoal", hex: "#4a4d55", tone: "neutral", art: "trousers",
      description: "Tailored wool flannel trousers in charcoal. Warm, with a soft drape." },
    { id: "chino-shorts", name: "Chino Shorts", category: "bottom",
      minFeels: 22, maxFeels: 40, styles: ["everyday", "smart"], color: "Tan", hex: "#c4a77b", tone: "neutral", art: "shorts",
      description: "Mid-rise cotton twill shorts in tan. Four-pocket styling. Made for hot, dry days." },
    { id: "running-shorts", name: "Running Shorts", category: "bottom",
      minFeels: 18, maxFeels: 40, breathable: true, styles: ["active"], color: "Black", hex: "#25252a", tone: "neutral", art: "shorts",
      description: "Lightweight running shorts in black with a liner and zip key pocket." },
    { id: "joggers-grey", name: "Tapered Joggers", category: "bottom",
      minFeels: 2, maxFeels: 20, styles: ["active", "everyday"], color: "Heather grey", hex: "#8e9197", tone: "neutral", art: "joggers",
      description: "Tapered loopback joggers in heather grey. Drawstring waist, rib cuffs." },
    { id: "joggers-fleece", name: "Fleece-Lined Joggers", category: "bottom",
      minFeels: -10, maxFeels: 10, styles: ["active", "everyday"], color: "Black", hex: "#242428", tone: "neutral", art: "joggers",
      description: "Heavyweight fleece-lined joggers in black. Insulated for properly cold days." },

    // ── Outerwear ────────────────────────────────────────────────────────────
    { id: "rain-shell", name: "Technical Rain Shell", category: "outerwear",
      minFeels: 4, maxFeels: 22, waterproof: 2, windproof: true, styles: ["active", "everyday"], color: "Black", hex: "#20252b", tone: "neutral", art: "shell",
      description: "Waterproof, windproof 3-layer shell in black. Taped seams, adjustable hood." },
    { id: "rain-packable", name: "Packable Rain Jacket", category: "outerwear",
      minFeels: 12, maxFeels: 27, waterproof: 2, windproof: true, breathable: true, styles: ["everyday", "active"], color: "Mustard", hex: "#d9a93a", tone: "accent", art: "shell",
      description: "Featherweight waterproof jacket in mustard. Packs into its own pocket for warm, showery days." },
    { id: "windbreaker-green", name: "Nylon Windbreaker", category: "outerwear",
      minFeels: 10, maxFeels: 21, waterproof: 1, windproof: true, styles: ["active", "everyday"], color: "Forest green", hex: "#2e5e4f", tone: "accent", art: "windbreaker",
      description: "Lightweight ripstop windbreaker in forest green. Elastic hood and cuffs. Packable." },
    { id: "denim-jacket", name: "Classic Denim Jacket", category: "outerwear",
      minFeels: 13, maxFeels: 22, styles: ["everyday"], color: "Faded blue", hex: "#6d8fb7", tone: "neutral", art: "denimjacket",
      description: "Denim trucker jacket in faded blue. Button front, two chest pockets." },
    { id: "bomber-olive", name: "Bomber Jacket", category: "outerwear",
      minFeels: 9, maxFeels: 19, waterproof: 1, styles: ["everyday", "smart"], color: "Olive", hex: "#565a3b", tone: "accent", art: "bomber",
      description: "Nylon bomber in olive with rib collar, cuffs and hem. Light padding." },
    { id: "overshirt-rust", name: "Wool-Blend Overshirt", category: "outerwear",
      minFeels: 12, maxFeels: 20, styles: ["everyday", "smart"], color: "Rust", hex: "#8b4c2e", tone: "accent", art: "overshirt",
      description: "Heavy wool-blend overshirt in rust. Two flap chest pockets. Wear it like a light jacket." },
    { id: "trench-beige", name: "Gabardine Trench Coat", category: "outerwear",
      minFeels: 7, maxFeels: 18, waterproof: 1, windproof: true, styles: ["smart"], color: "Beige", hex: "#c4a979", tone: "neutral", art: "trench",
      description: "Double-breasted cotton gabardine trench in beige. Belted, with storm flaps. Handles a shower." },
    { id: "overcoat-camel", name: "Wool Overcoat", category: "outerwear",
      minFeels: -5, maxFeels: 11, windproof: true, styles: ["smart"], color: "Camel", hex: "#a77c52", tone: "neutral", art: "overcoat",
      description: "Single-breasted wool overcoat in camel. Notch lapels, knee length." },
    { id: "puffer-navy", name: "Down Puffer Jacket", category: "outerwear",
      minFeels: -15, maxFeels: 9, windproof: true, styles: ["everyday", "active"], color: "Navy", hex: "#243150", tone: "neutral", art: "puffer",
      description: "Quilted down puffer in navy. Stand collar, two-way zip. Not for heavy rain." },
    { id: "parka-green", name: "Insulated Waterproof Parka", category: "outerwear",
      minFeels: -15, maxFeels: 7, waterproof: 2, windproof: true, styles: ["everyday", "active"], color: "Dark green", hex: "#2d3b34", tone: "neutral", art: "parka",
      description: "Insulated waterproof parka in dark green. Hood with faux-fur trim. For cold, wet days." },

    // ── Footwear ─────────────────────────────────────────────────────────────
    { id: "sneakers-white", name: "Leather Sneakers", category: "footwear",
      minFeels: 6, maxFeels: 35, styles: ["everyday", "smart"], color: "White", hex: "#f1efe9", tone: "neutral", art: "sneaker",
      description: "Low-top buffed leather sneakers in white. Lace-up, tonal rubber sole." },
    { id: "runners-blue", name: "Running Shoes", category: "footwear",
      minFeels: 4, maxFeels: 38, breathable: true, styles: ["active"], color: "Steel blue", hex: "#3d6d9c", tone: "accent", art: "runner",
      description: "Cushioned mesh running shoes in steel blue. Light and breathable." },
    { id: "boots-hiking", name: "Waterproof Hiking Boots", category: "footwear",
      minFeels: -10, maxFeels: 18, waterproof: 2, styles: ["active", "everyday"], color: "Brown", hex: "#6b4a32", tone: "neutral", art: "boot",
      description: "Waterproof oiled nubuck boots in brown. Grippy lug sole for wet paths." },
    { id: "chelsea-black", name: "Waterproof Leather Chelsea Boots", category: "footwear",
      minFeels: -5, maxFeels: 20, waterproof: 2, styles: ["smart", "everyday"], color: "Black", hex: "#232326", tone: "neutral", art: "chelsea",
      description: "Black leather Chelsea boots with a waterproof lining and a rubber sole." },
    { id: "chelsea-suede", name: "Suede Chelsea Boots", category: "footwear",
      minFeels: 4, maxFeels: 20, rainSensitive: true, styles: ["smart"], color: "Tan", hex: "#a97b50", tone: "neutral", art: "chelsea",
      description: "Suede Chelsea boots in tan. Elastic side panels. Keep them out of the rain." },
    { id: "loafers-suede", name: "Suede Loafers", category: "footwear",
      minFeels: 14, maxFeels: 30, rainSensitive: true, styles: ["smart"], color: "Chocolate", hex: "#5b3e2c", tone: "neutral", art: "loafer",
      description: "Suede penny loafers in chocolate. Smart without trying." },
    { id: "slipons-canvas", name: "Canvas Slip-Ons", category: "footwear",
      minFeels: 16, maxFeels: 35, rainSensitive: true, styles: ["everyday"], color: "Black", hex: "#26262a", tone: "neutral", art: "slipon",
      description: "Canvas slip-on sneakers in black. Elastic side gussets. They soak through in rain." },
    { id: "sandals-leather", name: "Leather Strap Sandals", category: "footwear",
      minFeels: 23, maxFeels: 40, waterproof: 1, styles: ["everyday"], color: "Brown", hex: "#7a5236", tone: "neutral", art: "sandal",
      description: "Leather strap sandals with a moulded footbed. Fine with wet feet on a hot day." },

    // ── Accessories ──────────────────────────────────────────────────────────
    { id: "umbrella", name: "Compact Folding Umbrella", category: "accessory", need: "rain",
      styles: ["everyday", "smart", "active"], color: "Black", hex: "#25272b", tone: "neutral", art: "umbrella",
      description: "Compact folding umbrella in black. Automatic open and close." },
    { id: "sunglasses", name: "Tortoiseshell Sunglasses", category: "accessory", need: "sun",
      styles: ["everyday", "smart", "active"], color: "Tortoiseshell", hex: "#7a4a24", tone: "neutral", art: "sunglasses",
      description: "Acetate sunglasses with green lenses and 100% UV protection." },
    { id: "cap-beige", name: "Cotton Baseball Cap", category: "accessory", need: "sun-head",
      styles: ["everyday", "active"], color: "Beige", hex: "#cdbb95", tone: "neutral", art: "cap",
      description: "Six-panel cotton twill cap in beige. Shades your face and neck." },
    { id: "bucket-hat", name: "Bucket Hat", category: "accessory", need: "sun-head",
      styles: ["everyday", "smart"], color: "Navy", hex: "#2b3755", tone: "neutral", art: "buckethat",
      description: "Cotton bucket hat in navy. All-round brim for sun on the ears and neck." },
    { id: "beanie-grey", name: "Wool Knit Beanie", category: "accessory", need: "cold-head",
      styles: ["everyday", "active", "smart"], color: "Heather grey", hex: "#9a9ca1", tone: "neutral", art: "beanie",
      description: "Rib knit wool beanie in heather grey. Folded brim." },
    { id: "scarf-wool", name: "Wool Scarf", category: "accessory", need: "cold-neck",
      styles: ["everyday", "smart"], color: "Navy", hex: "#2c3a5c", tone: "neutral", art: "scarf",
      description: "Soft lambswool scarf in navy. Keeps wind off your neck." },
    { id: "gloves-leather", name: "Lined Leather Gloves", category: "accessory", need: "cold-hands",
      styles: ["everyday", "smart", "active"], color: "Dark brown", hex: "#3d2b20", tone: "neutral", art: "gloves",
      description: "Cashmere-lined leather gloves in dark brown." }
  ];

  return { CATALOG_VERSION, items };
})();

if (typeof window !== "undefined") window.WardrobeCatalog = WardrobeCatalog;
if (typeof module !== "undefined" && module.exports) module.exports = WardrobeCatalog;
