# SkyWardrobe

SkyWardrobe is a real-time weather-integrated wardrobe assistant. It translates local weather metrics (temperature, humidity, precipitation, wind speed) into context-aware, stylist-oriented clothing recommendations.

This repository is split into three standalone versions, all featuring current weather, wardrobe recommendations, and the full Rain & Radar feature set (interactive precipitation radar, rain forecast graph, next-rain summary, hourly timeline, insights, and rain-aware wardrobe advice):
1. **[SkyWardrobe-Web](./SkyWardrobe-Web)**: The Express/Node.js web application containing the dynamic, SQLite-backed wardrobe recommendation engine, styling logic, and interactive dashboard UI. Holds the OpenWeatherMap API key server-side.
2. **[SkyWardrobe-Docker](./SkyWardrobe-Docker)**: Production-ready Docker containerization of the web application for seamless deployment on Linux (Ubuntu), macOS, and Windows.
3. **[SkyWardrobe-Android](./SkyWardrobe-Android)**: A fully standalone Capacitor-wrapped mobile build with an on-device (JSON-based) wardrobe engine and no backend of its own — it calls OpenWeatherMap and RainViewer directly from the device. Because a shipped app bundle can't hide a secret, its API key is expected to be extractable; see its own README for that tradeoff and the mitigation (a key dedicated to the app).

## Project Architecture

```mermaid
graph TD
    A[Web Browser] -->|Fetch weather & outfit| B(Express Server: logic.js)
    B -->|Fetch current weather & forecast| C[OpenWeatherMap API]
    B -->|Load the wardrobe| D[(SQLite Database: wardrobe.db)]
    A -->|Radar tiles/metadata, no key needed| F[RainViewer API]

    E[Android App - Capacitor WebView] -->|Fetch weather/forecast/geocode directly, key shipped on-device| C
    E -->|Radar tiles/metadata, no key needed| F
    E -->|Pick outfit on-device| G[(clothing_items.json)]

    H[Docker Container] -->|Encapsulates Node backend + SQLite DB + static UI| B
```

## Outfit of the day: how it decides

Since 2026-12-06 the outfit is planned by one shared, pure module, `www/services/outfit-engine.js`. The server runs it for `/weather`, and the page runs it again for **Another look**, so the two always agree (the day and the look number seed the choices; there's no `Math.random`). The wardrobe is `www/data/wardrobe-catalog.js` (49 garments, each with a "feels like" temperature band, rain and wind ratings, styles, colour and a drawing).

1. **Which hours.** The rest of today until 10pm; from 7pm on, tomorrow 7am–10pm. Tonight's rain doesn't dress you for a dry tomorrow.
2. **What they're like.** From the 3-hourly forecast plus the current reading: coldest and warmest "feels like" (and when), rain chance and amount, snow, wind and gusts, sun, humidity.
3. **Layers.** A base top for the warm part of the day; a mid layer when it's cold all day; a jacket when the cold part is below 16°, or for rain, wind or snow (waterproof when it'll really rain). Bottoms and shoes suit the whole day (no shorts with a cold morning; no suede or canvas in rain). Extras only for real needs: umbrella (not when gusts are too strong), sunglasses and a hat for sun, beanie, scarf and gloves for cold.
4. **Scoring.** Temperature fit, weather bonuses, the look's style (Everyday / Smart casual / Active), colours (one accent colour at most, no double denim) and a seeded tie-break. Each pick comes with a one-line reason, plus up to three tips (when the jacket can come off, the driest stretch, too windy for an umbrella…).

Pictures are SVGs drawn in code (`www/components/outfit-art.js`), one per kind of garment, in the garment's colour.

## Radar: RainViewer's free API since 2026

RainViewer cut its free API on 1 January 2026 ([transition FAQ](https://www.rainviewer.com/api/transition-faq.html)): radar tiles only up to **zoom 7** (zoom 8+ returns a grey "Zoom Level Not Supported" tile), **no nowcast/forecast frames** (only the past 2 hours), and **one colour scheme** (Universal Blue). The map opens at zoom 8, so until 2026-12-06 it showed no rain at all. The radar now asks for zoom-7 tiles and lets Leaflet stretch them (`maxNativeZoom`), loads each frame invisibly before swapping it in (no blank flashes), and its legend matches Universal Blue. The Android build (`SkyWardrobe-Android/`) still has the old radar and outfit code: same fix to do there.

## Folder Structure
* `SkyWardrobe-Web/`: The web application. Includes the Express backend server, SQLite wardrobe database, seeder scripts, and frontend static assets.
* `SkyWardrobe-Docker/`: The Dockerized web application with Dockerfile, docker-compose.yml, and automated container startup orchestration.
* `SkyWardrobe-Android/`: The Capacitor mobile wrapper. Fully standalone — talks directly to OpenWeatherMap and RainViewer, no server required.
