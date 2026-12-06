# SkyWardrobe Web

SkyWardrobe Web is the web-based version of the SkyWardrobe real-time weather advisor. It features a responsive dashboard interface that fetches live weather metrics and maps them to a local SQLite database of clothing items to generate a dynamic "Outfit of the Day".

## Features
* **Live Weather Integration**: Connects to the OpenWeatherMap API to retrieve current conditions (temperature, feels-like temperature, humidity, wind speed, gusts, cloud cover, and precipitation).
* **Outfit of the day, planned for the whole day**: dresses you for the rest of today (or tomorrow, once it's evening) from the forecast, not just this minute: a top for the warm part, a layer or jacket for the cold part, rain or wind, then bottoms, shoes and only the extras the weather calls for. Every piece says why it was picked. See [How the outfit is chosen](../README.md#outfit-of-the-day-how-it-decides).
* **Pictures of every piece**: each garment is drawn in code as an SVG in its own colour (`www/components/outfit-art.js`), so nothing is downloaded or licensed. A catalogue item with a `photo` shows that instead.
* **Another look**: cycles Everyday, Smart casual and Active looks. The same day and look always give the same outfit.
* **SQLite wardrobe**: 49 garments, seeded from `www/data/wardrobe-catalog.js` into `wardrobe.db`. The server re-seeds by itself when the catalogue's version goes up.
* **Resilient Fallback Mode**: Serves pre-configured mock weather values if the external API is offline or key configuration is missing (the outfit still works, from those values).

## Getting Started

### 1. Prerequisites
Ensure you have [Node.js](https://nodejs.org) installed on your system.

### 2. Configuration
Create a `.env` file in the root of the `SkyWardrobe-Web/` directory with your OpenWeatherMap credentials:
```env
OPENWEATHER_KEY=your_openweather_api_key
OPENWEATHER_CITY=Melbourne,AU
```

### 3. Install Dependencies
```bash
npm install
```

### 4. The wardrobe database
Nothing to do: on start the server creates `wardrobe.db` (or upgrades an old one) from the catalogue. To reset it by hand:
```bash
npm run seed-db
```

### 5. Run the Server
Start the Express server locally:
```bash
npm start
```
Once started, navigate to `http://localhost:3000` in your web browser.

## Scripts
* `npm run build`: Generates the client-side configuration bundle `www/config.js` with your environment variables.
* `npm run init-db`: Creates the `wardrobe_items` table in SQLite.
* `npm run seed-db`: Clears and repopulates the wardrobe database from `www/data/wardrobe-catalog.js`.
* `npm test`: Syntax checks plus the unit tests in `tests/` (outfit rules, radar, rain).

## Adding or changing garments
Edit `www/data/wardrobe-catalog.js` (its header explains every field), then bump `CATALOG_VERSION` so running servers re-seed. If the garment needs a drawing that doesn't exist yet, add it to `www/components/outfit-art.js`. Copy the same files to `SkyWardrobe-Docker/` (the two share `www/`, `logic.js` and the tests).
