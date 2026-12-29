# Atmosphere Atlas

**Explore the Weather of Earth.** A live weather atlas built around an interactive 3D planet: pick any place and the globe flies there, while the panel turns into a window on that city's sky.

[Türkçe README](README.tr.md)

![Main screen with the 3D globe, the weather panel and the hourly timeline](docs/screenshot-explore.png)

**Live demo:** <https://cumalibilgic.github.io/atmosphere-atlas/>

## Features

- **Real-time 3D Earth**: day and night surfaces, city lights only on the night side, terrain shading, ocean glint and a physically inspired atmospheric halo. The terminator is computed from the sun's position at the current UTC time.
- **Live weather anywhere**: search any city, click any point on the globe, or use your location.
- **Weather mood**: sun, cloud, rain, snow, fog and thunderstorm scenes, each with separate day and night versions, drive the panel, the accent colors and the optional sound.
- **Atmosphere Timeline**: 24 hours with a temperature curve. Select an hour to preview the whole interface at that time, clearly labelled as a forecast.
- **7-Day Forecast** on a shared temperature scale; select a day to open its hours.
- **Sun Path** with sunrise, sunset and daylight length, including polar day and polar night.
- **European AQI** with PM2.5, PM10, O₃ and NO₂.
- **City Comparison Lab**: up to three cities side by side, linked on the globe, with 24-hour curves aligned to the same moment.
- **Discover Earth**: finds cold, warm, rainy, windy or night-time cities among 24 sample cities using their current weather.
- Favorites, °C/°F, km/h, mph, m/s, 12/24-hour clock, Turkish and English, ambient sound synthesised in the browser.

| Forecast preview | Comparison | Phone |
| --- | --- | --- |
| ![Forecast preview of a future hour](docs/screenshot-preview.png) | ![Three cities compared](docs/screenshot-compare.png) | ![Phone layout](docs/screenshot-mobile.png) |

## Tech stack

HTML, CSS and JavaScript modules, [Three.js](https://threejs.org/), [Globe.gl](https://globe.gl/), [Vite](https://vite.dev/) and [Vitest](https://vitest.dev/). No UI framework, backend, database or API key.

## Getting started

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev       # development server on http://localhost:5173
npm test          # unit tests
npm run build     # production build in dist/
npm run preview   # serve the production build locally
```

Add `?renderer=2d` to the URL to force the 2D map used when WebGL is unavailable.

## Deploy to GitHub Pages

1. Create a repository named `atmosphere-atlas` and push this folder to its `main` branch.
2. On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab. If the first run started before step 2 and failed, run **Deploy to GitHub Pages** again.

The build uses relative asset paths and hash routes, so it works under `/<repository>/`, on a root domain, and when a deep link is opened directly.

## Architecture

- `state/store.js` holds one state object. Components subscribe to the keys they need.
- `app/actions.js` is the only place that loads data or writes to storage.
- `app/selectors.js` decides whether the interface shows "now" or a forecast hour, so the two never mix.
- `globe/globeScene.js` (3D) and `globe/flatMap.js` (2D) expose the same methods and are interchangeable.
- API times are treated as wall-clock time of the selected city, never of the browser.
- The 3D code is a separate chunk that loads after the interface. Render resolution and particle count drop automatically on slow devices, and rendering pauses in hidden tabs.

```text
src/
  main.js        start-up and wiring
  api/           Open-Meteo clients, retry and backoff, normalizing
  app/           actions, selectors, animation loop
  components/    search, weather panel, timeline, forecast, comparison, ...
  data/          verified sample cities
  effects/       weather canvas and ambient sound
  globe/         3D scene, shaders, markers, controls, 2D fallback
  state/         store, storage, hash routes
  styles/        tokens, base, layout, components, effects, responsive
  utils/         units, time, solar position, weather codes, translations
scripts/         texture preparation (Python, optional)
tests/           unit tests
```

## Data and licenses

| What | Source | License |
| --- | --- | --- |
| Weather, air quality, geocoding | [Open-Meteo](https://open-meteo.com/) ([terms](https://open-meteo.com/en/terms)) | CC BY 4.0 data, free API for non-commercial use |
| Air quality model | [CAMS](https://atmosphere.copernicus.eu/), via Open-Meteo | see Open-Meteo |
| Place names | [GeoNames](https://www.geonames.org/), via Open-Meteo | CC BY 4.0 |
| Earth surface and night lights | NASA Blue Marble and Black Marble | [details](public/textures/README.md) |
| Cloud layer, icons, logo, sound | Made for this project | MIT |
| Archivo typeface | The Archivo Project Authors | [SIL OFL 1.1](public/licenses/Archivo-OFL.txt) |
| Code | This repository | [MIT](LICENSE) |

Values come from numerical weather models. They are not ground station measurements.

## Privacy

There are no accounts, cookies or trackers. The coordinates of the selected place are sent to Open-Meteo. **Use my location** asks for permission only when pressed; those coordinates are sent for the same purpose but are not stored or written to the URL. Preferences, favorites and recent weather stay in the browser's LocalStorage and can be deleted from the "Data and privacy" dialog.

## Accessibility

- All core functions work with a keyboard. Search follows the ARIA combobox pattern, and dialogs use the native `<dialog>` element.
- Globe markers are real buttons, and loading and error states are announced.
- Animations are off by default when the system asks for reduced motion; visitors can turn them on in settings. There are no fast flashes.

## Known limitations

- The cloud layer on the globe is decorative, not satellite imagery.
- Points picked on the globe show coordinates, because no reverse geocoding service is used.
- Discover Earth looks at 24 sample cities, not at the whole world.
- Sun Path shows elapsed daylight, not exact solar azimuth.
- The free Open-Meteo API has request limits and does not allow commercial use.
- Flags are shown as country codes, because Windows does not render flag emoji.

## Ideas for later

- Offline support with a service worker
- Radar or satellite cloud layer from an open source
- Historical comparison with the Open-Meteo archive API
