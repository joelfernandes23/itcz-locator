# meteorology

Meteorological **feature extraction** from open weather data — not another field
renderer. Identify and label the features other tools leave implicit, and explain
them. First feature: the **Intertropical Convergence Zone (ITCZ)** drawn live on a
map, with 24-hour / 3-day / 7-day windows.

Destined for `met.joel-fernandes.com`.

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

## Planned deployment

Scheduled Lambda (`index.mjs`, EventBridge every 6 h) → writes `itcz.json` to an
S3 bucket → CloudFront serves both the static site and the JSON at
`met.joel-fernandes.com`. Terraform IaC, mirroring the personal-website repo.

## Roadmap

ITCZ (now) → jet-stream axis → anomaly maps → ENSO/MJO state → atmospheric rivers.

## Notes / TODO

- **Map tiles:** the prototype uses `tile.openstreetmap.org`, whose policy forbids
  production use — switch to a keyed provider (MapTiler/Stadia) before going live.
- **Climatology prior** is August-only; add all 12 months in `derive.mjs`.
