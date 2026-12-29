# v2.0.0 — Cinematic Earth

Atmosphere Atlas becomes a cinematic view of the planet's weather, and gains global layers from NOAA.

**Live demo:** https://cumalibilgic.github.io/atmosphere-atlas/

## Highlights

- **Cinematic camera transitions.** Every city change is one continuous flight, also when you change your mind halfway.
- **Weather Cinema.** Sun, rain on glass, snow, fog, thunderstorms and moonlit nights in one shader, driven by the forecast.
- **NOAA GFS global layers.** Temperature, wind, cloud cover and precipitation from the complete 0.5° model grid, decoded in the browser.
- **Weather Story.** A short English or Turkish text about the hours ahead, built from the hourly forecast.
- **Exploration.** Surprise me, a history of the last 12 places and a compare button in the weather panel.

## Improvements

- **Mobile:** search, globe, city, temperature and condition share the first screen, down to 320 px wide phones. Vertical swipes on the globe scroll the page.
- **Accessibility:** panel text keeps its contrast in bright sun and heavy snow, round controls keep their shape when focused, and reduced motion is respected.
- **Performance:** drawing stops in hidden tabs, off screen and, with reduced motion, when nothing changes. Global data loads only when a layer is switched on.
- **Fixes:** direct links to the comparison fill in the first city, the Discover card no longer shows a city you have left, clicking a city dot on the globe selects that city instead of a nearby point, and a drag that starts on a dot turns the globe.

## Tests and deployment

- Unit tests now also cover GRIB2 decoding, layer switching, network failures, camera flights, the weather story and the 2D map.
- Pull requests are tested and built by a separate CI workflow. Publishing to GitHub Pages works as before.

## Good to know

Global layers are a model forecast in three-hour steps, not live measurements or radar. City values and layers come from different models and can differ.
