# meteorology

Meteorological **feature extraction** from open weather data — not another field
renderer. Identify and label the features other tools leave implicit, and explain
them. First feature: the **Intertropical Convergence Zone (ITCZ)** drawn live on a
map, with 24-hour / 3-day / 7-day windows.

[Open the ITCZ map](https://joelfernandes23.github.io/itcz-locator/).

## How the ITCZ is derived

The ITCZ is the ascending branch of the Hadley cell — the tropical rain belt. Per
5° of longitude we take the **precipitation-weighted mean latitude** (centroid),
searched only within a seasonal window so it locks onto the ITCZ / monsoon trough
rather than the SPCZ or equatorial-ocean convection. Position is 100% live data;
the window is only a prior. Source: [Open-Meteo](https://open-meteo.com/) daily
precipitation (ECMWF/GFS), free tier, no key.

## Layout

```
backend/itcz/
  derive.mjs   # pure logic: fetch Open-Meteo, compute the axis (24h/3d/7d)
  run.mjs      # local: writes frontend/data/itcz.json
  index.mjs    # Lambda handler: writes itcz.json to S3 (6-hourly schedule)
frontend/
  index.html   # Leaflet map, reads ./data/itcz.json
  data/        # generated ITCZ json (gitignored)
```

## Run locally

```bash
node backend/itcz/run.mjs          # ~5 min (paced to respect API rate limits)
cd frontend && python3 -m http.server 8000   # open http://localhost:8000
```

## Data refresh and deployment

The **Refresh ITCZ data** workflow runs at 06:23 and 18:23 UTC. It generates and
validates all three time windows, then commits the output to the
`weather-data` branch. Each commit updates `latest.json` and adds a copy under
`snapshots/` named by its UTC generation time. Failed fetches and invalid
snapshots leave the last successful result in place.

The **Publish ITCZ map** workflow copies `latest.json` into the Pages build as
`data/itcz.json`. It runs after a successful refresh and when map files or the
license change on `main`. Publishing uses the saved JSON and makes no
Open-Meteo requests.

To retry generation, run **Refresh ITCZ data** from the Actions tab on `main`.
To retry a deployment using the existing snapshot, run **Publish ITCZ map**.
GitHub schedules can start later than their specified time.

## Checks

Run `node --test backend/itcz/derive.test.mjs` to test derivation and snapshot
validation with simulated weather data. CI also checks the map JavaScript.

## Roadmap

ITCZ (now) → jet-stream axis → anomaly maps → ENSO/MJO state → atmospheric rivers.

## Notes / TODO

- **Climatology prior** is August-only; add all 12 months in `derive.mjs`.

## License

The ITCZ Locator source code is licensed under the [PolyForm Noncommercial
License 1.0.0](LICENSE). Commercial use requires separate permission from
Joel Fernandes. Third-party components and weather data retain their own terms.
