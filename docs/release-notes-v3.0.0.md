# v3.0.0 — Atmosphere in Depth

Atmosphere Atlas now travels: around the world, up through the atmosphere and back to 1940.

**Live demo:** https://cumalibilgic.github.io/atmosphere-atlas/

## Highlights

- **World Tour.** Up to seven stops chosen from the current weather of 24 sample cities, each with its reason. Pause, skip or go back at any time; the tour also pauses when you drag the globe or choose a city.
- **Time Machine.** Compare any day since 2 January 1940 with the same day of the newest year in the archive, with an animated temperature chart of 31 days. A link keeps the chosen date.
- **Atmosphere Levels.** The wind layer climbs from 10 m to 850, 700, 500, 250 and 100 hPa. The legend names the level, its approximate height, the model time and the wind above the selected city.

## Changes

- "Surprise me" is now an icon-only button.
- The Time Machine is a fourth entry in the navigation. The surface layers, comparison and favorites work as before.

## Accessibility

- With reduced motion the tour waits for you at every stop, and the chart is complete from the start.
- The tour player and the chart's playhead work with the keyboard. The player's buttons are at least 44 px wide on phones.

## Data

- **ERA5 reanalysis** (Copernicus Climate Change Service, ECMWF) through Open-Meteo, on a grid of about 25 km. Both compared periods come from this one model.
- **NOAA GFS** for all wind levels, 0.5° grid, read directly in the browser.

## Good to know

- The newest ERA5 days arrive about five days late. Missing days stay empty.
- One day or month shows weather, not climate change.
- Where the ground is above a pressure level, the wind map stays empty.
- In desktop windows up to 1000 px high, the level buttons are hidden while the tour is open.
