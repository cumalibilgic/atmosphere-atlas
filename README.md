<div align="center">

<img src="public/favicon.svg" width="88" height="88" alt="Atmosphere Atlas logo: a planet inside an orbit">

# Atmosphere Atlas

**Explore the Weather of Earth**

A cinematic 3D weather atlas that runs in the browser. Pick any place on the planet, fly there in one continuous move and watch its real weather take over the scene.

[![CI](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/cumalibilgic/atmosphere-atlas/actions/workflows/deploy.yml)
[![Version](https://img.shields.io/github/package-json/v/cumalibilgic/atmosphere-atlas?label=version&color=4a93e6)](package.json)
[![License: MIT](https://img.shields.io/github/license/cumalibilgic/atmosphere-atlas?color=4a93e6)](LICENSE)

**[Open the live demo](https://cumalibilgic.github.io/atmosphere-atlas/)** · [Türkçe](README.tr.md)

</div>

![Atmosphere Atlas showing the sunlit Earth, an overcast New York and the forecast for the next 24 hours](docs/screenshot-explore.webp)

## Live Demo

**<https://cumalibilgic.github.io/atmosphere-atlas/>** needs no account and no API key.

[![A 32 second demo: the world tour flies to two stops, the wind layer climbs to the jet stream, and the Time Machine compares Yakutsk in 1976 and 2026](docs/demo.webp)](docs/demo.mp4)

<sub>Recorded in the running app with live data. <a href="docs/demo.mp4">Watch it as a sharper MP4</a>.</sub>

## Key Features

- **The whole planet**: search a city, click any point on the globe or use your location.
- **Live conditions**: temperature, wind, humidity, pressure, UV index, sun path and European air quality.
- **24 hours and 7 days**: select an hour and the whole interface previews that moment, clearly marked as a forecast.
- **City Comparison Lab**: up to three cities side by side, with temperature curves aligned to the same moment.
- **World Tour**: seven stops chosen from current weather, flown one after the other. Pause, skip or go back at any time.
- **Time Machine**: any day since 1940 next to the same day of the newest year, with an animated chart of 31 days.
- **Atmosphere Levels**: wind from the surface up to the jet stream and the lower stratosphere.
- **Exploration**: Discover Earth, Surprise me, favorites and a history of the last 12 places.
- **Your way**: Turkish and English (the first visit follows your browser), °C and °F, km/h, mph and m/s, 12 and 24-hour clock, optional ambient sound.

## Cinematic Earth

Day, night and terminator follow the real position of the sun in UTC. City lights appear only on the dark side, and a thin atmosphere scatters blue at the limb and amber along the edge of night.

The camera makes every trip one move: it rises, turns the short way round and descends. Choosing another city in mid-flight bends the path instead of cutting it, and dragging hands control back at once.

## Weather Cinema

![Snow falling behind the weather panel for Québec](docs/screenshot-weather.webp)

One shader draws sun, cloud, rain on glass, layered snow, drifting fog, distant lightning and moonlit nights. The forecast drives it: cloud cover, precipitation, wind, time of day and the current moon phase. Brightness is limited wherever text stands, so the numbers stay readable in full sun and heavy snow.

## Global Weather Layers

![Wind at 250 hPa over the Americas: jet streams, streamlines, the level buttons and a legend](docs/screenshot-wind.webp)

Temperature, wind, cloud cover and precipitation come from the complete 0.5° grid of the **NOAA GFS** model, not from a handful of cities stretched over a map. The browser requests only the bytes of one field (roughly 170 to 280 KB, two fields for wind) and decodes the GRIB2 data itself. The legend always names the model run and the time shown.

### Atmosphere Levels

The wind layer can climb from 10 m to 850, 700, 500, 250 and 100 hPa, roughly 1.5 to 16 km. The legend names the level, its approximate height and the wind above the selected city. Where the ground is higher than the level, as in Tibet at 700 hPa, the map stays empty instead of showing the model's extrapolated values.

## World Tour

![The tour stops in Yakutsk, the coldest place in the sample pool at −43°C](docs/screenshot-tour.webp)

The tour reads the current weather of 24 sample cities and picks up to seven: the coldest and warmest of them, then storm, snow, rain, strong wind, humid air or a clear sky where they really occur. The card names the reason for each stop. Dragging the globe, choosing a city or opening another view pauses the tour. With reduced motion it never advances by itself.

## Time Machine

![New York on 8 December 1976 and 2026: a table and a chart of 31 days](docs/screenshot-past.webp)

Pick a date from 2 January 1940 onwards and compare it with the same day of the newest year in the archive. Both sides come from one model, the **ERA5** reanalysis, so they are comparable. The newest days arrive about five days late, and days without data stay empty. One day or month shows weather, not climate change.

## Weather Story

> In Québec, snow is expected this afternoon. In the evening, the rain or snow is expected to ease. The chance of precipitation peaks around 14:00 at 95%.

A few sentences describe the hours ahead in English or Turkish. They are built by fixed rules from the hourly forecast, without a language model, and are always worded as a forecast.

## Screenshots

### City comparison

![Istanbul, Tokyo and London compared in a table and on one chart](docs/screenshot-compare.webp)

### Mobile

| First screen | Wind levels | World Tour |
| :---: | :---: | :---: |
| <img src="docs/screenshot-mobile.webp" width="260" alt="Phone view with search, compact globe, city, temperature and condition"> | <img src="docs/screenshot-mobile-layers.webp" width="260" alt="Phone view with the open layer menu, six wind levels and the legend"> | <img src="docs/screenshot-mobile-tour.webp" width="260" alt="Phone view with the tour player above the navigation"> |

## Architecture

- **One store, one direction.** `state/store.js` holds the state, `app/actions.js` is the only place that loads data or writes to storage, and components subscribe to the keys they need.
- **Two interchangeable planets.** `globe/globeScene.js` (WebGL) and `globe/flatMap.js` (2D) expose the same methods.
- **Logic without WebGL.** Camera, scene parameters, story and GRIB2 reader are plain modules with unit tests.
- **Honest time.** API times stay wall-clock time of the selected city, never of the browser.
- **Light by default.** The 3D code loads after the interface. Resolution drops on slow devices, and drawing stops in hidden tabs, off screen and, with reduced motion, when nothing changes.

```text
src/
  api/           Open-Meteo clients, ERA5 archive, NOAA GFS and GRIB2 reader, retry and backoff
  app/           actions, selectors, world tour, animation loop
  components/    search, weather panel, story, layers, timeline, comparison, ...
  data/          sample cities
  effects/       weather shader, 2D fallback, ambient sound
  globe/         3D scene, shaders, camera, wind lines, 2D map
  state/         store, storage, hash routes
  styles/        tokens, base, layout, components, effects, responsive
  utils/         units, time, solar position, story, translations
tests/           unit tests
scripts/         texture preparation (Python, optional)
docs/            screenshots, demo, branding, release notes
```

## Tech Stack

[Three.js](https://threejs.org/) and GLSL, [Globe.gl](https://globe.gl/), [Vite](https://vite.dev/), [Vitest](https://vitest.dev/), and plain JavaScript modules, HTML and CSS. No UI framework, backend, database or API key.

## Installation

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/cumalibilgic/atmosphere-atlas.git
cd atmosphere-atlas
npm ci
npm run dev       # http://localhost:5173
```

`npm run build` writes the production site to `dist/`, and `npm run preview` serves it locally.

## Testing

```bash
npm test
```

The unit tests cover GRIB2 decoding, layer switching, wind levels, archive dates, the world tour, network failures, camera flights, time zones, the weather story, stored data and the 2D map. [CI](.github/workflows/ci.yml) runs them together with the production build on every pull request.

Add `?renderer=2d` to the URL to see the fallback for browsers without WebGL.

## GitHub Pages Deployment

1. Fork the repository or push it to your own.
2. Under **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`. The [deploy workflow](.github/workflows/deploy.yml) tests, builds and publishes the site.

Relative asset paths and hash routes let the same build work under `/<repository>/` and on a root domain.

The image for shared links is [docs/branding/social-preview.png](docs/branding/social-preview.png). GitHub does not read it from the repository: upload it once under **Settings → General → Social preview**. [How it is made](docs/branding/README.md).

## Data Sources and Licenses

| What | Source | License |
| --- | --- | --- |
| Weather, air quality, geocoding | [Open-Meteo](https://open-meteo.com/) | Data CC BY 4.0, free API for [non-commercial use](https://open-meteo.com/en/terms) |
| Global layers | [NOAA GFS](https://registry.opendata.aws/noaa-gfs-bdp-pds/) on AWS | US government work, public domain |
| Air quality model | [CAMS](https://atmosphere.copernicus.eu/), via Open-Meteo | See Open-Meteo |
| Historical weather | [ERA5](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels) (Copernicus Climate Change Service, ECMWF), via [Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api) | CC BY 4.0 |
| Place names | [GeoNames](https://www.geonames.org/), via Open-Meteo | CC BY 4.0 |
| Earth surface and night lights | NASA Blue Marble and Black Marble | [Details](public/textures/README.md) |
| Archivo typeface | The Archivo Project Authors | [SIL OFL 1.1](public/licenses/Archivo-OFL.txt) |
| Clouds, icons, logo, sound | Made for this project | MIT |

## Privacy

No accounts, cookies or trackers. The coordinates of the place you select, and the date in the Time Machine, go to Open-Meteo. A global layer downloads a file from NOAA's archive without sending a place. **Use my location** asks only when pressed, and that position is neither stored nor written to the URL. Preferences, favorites, history and recent weather stay in your browser and can be deleted under "Data and privacy".

## Accessibility

- Works with a keyboard. Search follows the ARIA combobox pattern, globe markers are real buttons, and loading and errors are announced.
- Follows the system setting for reduced motion, and visitors can override it. Nothing flashes quickly.
- Text contrast in the weather panel was measured on rendered pages in sun, snow, fog, rain, storm and at night, against the WCAG AA limits.

## Known Limitations

- All values come from weather models, not from stations. City panel and global layers use different models and can differ.
- Global layers show the nearest three-hour step. They are not radar or live measurements.
- The wind lines show one moment; their movement illustrates direction and speed.
- The clouds shown by default are decorative and disappear while a layer is on.
- ERA5 describes grid cells of about 25 km. Coasts, mountains and cities can differ from a local station, and early decades rest on fewer observations.
- Heights of pressure levels are averages; the real height changes with the weather.
- Discover Earth and the World Tour look at 24 sample cities, not at the whole world.
- Points picked on the globe are named by their coordinates, because no reverse geocoding service is used.

## License

[MIT](LICENSE) © Cumali Bilgiç
