// Derive the ITCZ axis from live Open-Meteo precipitation.
//
// Sample a lon/lat grid over the tropics, sum per-day precip per point, then per
// longitude take the precipitation-weighted latitude (centroid) within a seasonal
// search window. The window (a climatological prior) isolates the ITCZ / monsoon
// trough from other convergence zones (SPCZ, equatorial ocean); the *position*
// inside the window comes entirely from live precipitation.

const LON_STEP = 5;
const LAT_MIN = -20, LAT_MAX = 32.5, LAT_STEP = 2.5;
const BATCH = 90;
const PACE_MS = 18_000;      // between batches, to stay under the per-minute cap
const SEARCH_HALF = 13;      // deg around seasonal prior to search
const CENTROID_HALF = 8;     // deg around local peak to average
const MIN_PEAK_MM = 12;      // 7-day peak below this => dry / undefined
const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

// Monthly climatological ITCZ / monsoon-trough latitude by [lng, lat], used ONLY
// as a search prior (never as the reported position). One row per calendar month
// would be ideal; for now August (index used) — extend to 12 rows later.
const CLIM_AUG = [
  [-180,9],[-160,10],[-140,10],[-120,11],[-100,11],[-90,12],[-80,12],[-70,11],
  [-60,11],[-40,10],[-20,10],[-10,12],[0,15],[10,18],[20,19],[30,19],[40,20],
  [50,20],[60,22],[70,24],[75,25],[80,24],[90,22],[100,20],[110,18],[120,15],
  [130,13],[140,12],[150,11],[160,10],[170,9],[180,9],
];

function prior(lon, clim = CLIM_AUG) {
  const xs = clim.map((c) => c[0]);
  if (lon <= xs[0]) return clim[0][1];
  if (lon >= xs[xs.length - 1]) return clim[clim.length - 1][1];
  for (let i = 1; i < clim.length; i++) {
    if (lon <= xs[i]) {
      const [x0, y0] = clim[i - 1], [x1, y1] = clim[i];
      return y0 + ((y1 - y0) * (lon - x0)) / (x1 - x0);
    }
  }
  return clim[clim.length - 1][1];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBatch(batch) {
  const params = new URLSearchParams({
    latitude: batch.map((p) => p[1]).join(','),
    longitude: batch.map((p) => p[0]).join(','),
    daily: 'precipitation_sum',
    past_days: '7',
    forecast_days: '1',
    timezone: 'UTC',
  });
  const url = `${ENDPOINT}?${params}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (res.status === 429) { await sleep(65_000); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return Array.isArray(data) ? data : [data];
    } catch (e) {
      await sleep(3_000 * (attempt + 1));
    }
  }
  throw new Error('fetch failed after retries');
}

function windowSum(arr, n) {           // last n complete days (drop forecast day)
  const past = arr.length > 1 ? arr.slice(0, -1) : arr;
  return past.slice(-n).reduce((a, b) => a + b, 0);
}

// grid: Map<lon, Map<lat, number[]>> of per-day precip. Returns axis [[lon,lat]].
function axisFor(grid, lons, n, clim) {
  const axis = [];
  for (const lon of lons) {
    const col = grid.get(lon);
    const p0 = prior(lon, clim);
    const win = [];
    for (const [lat, arr] of col) {
      if (Math.abs(lat - p0) <= SEARCH_HALF) win.push([lat, windowSum(arr, n)]);
    }
    if (!win.length) continue;
    let latPk = win[0][0], peak = win[0][1];
    for (const [lat, mm] of win) if (mm > peak) { peak = mm; latPk = lat; }
    if (peak < (MIN_PEAK_MM * n) / 7) continue;
    let num = 0, den = 0;
    for (const [lat, mm] of win) {
      if (Math.abs(lat - latPk) <= CENTROID_HALF && mm > 0) { num += lat * mm; den += mm; }
    }
    if (den > 0) axis.push([lon, Math.round((num / den) * 100) / 100]);
  }
  return axis;
}

export async function deriveITCZ({ onProgress, clim = CLIM_AUG } = {}) {
  const lons = [];
  for (let x = -180; x < 180; x += LON_STEP) lons.push(x);
  const lats = [];
  for (let y = LAT_MIN; y <= LAT_MAX + 1e-6; y += LAT_STEP) lats.push(Math.round(y * 100) / 100);

  const points = [];
  for (const lon of lons) for (const lat of lats) points.push([lon, lat]);

  const grid = new Map(lons.map((lon) => [lon, new Map()]));
  let days = null;
  for (let i = 0; i < points.length; i += BATCH) {
    const batch = points.slice(i, i + BATCH);
    const res = await fetchBatch(batch);
    if (res.length !== batch.length) throw new Error('Incomplete precipitation batch');
    batch.forEach(([lon, lat], k) => {
      const { time, precipitation_sum: precipitation } = res[k]?.daily ?? {};
      if (!Array.isArray(time) || time.length !== 8 ||
          !Array.isArray(precipitation) || precipitation.length !== time.length ||
          !precipitation.every((value) => Number.isFinite(value) && value >= 0)) {
        throw new Error(`Incomplete precipitation series for ${lat}, ${lon}`);
      }
      days ??= time;
      if (!time.every((day, index) => day === days[index])) {
        throw new Error(`Mismatched observation dates for ${lat}, ${lon}`);
      }
      grid.get(lon).set(lat, precipitation);
    });
    onProgress?.(Math.min(i + BATCH, points.length), points.length);
    if (i + BATCH < points.length) await sleep(PACE_MS);
  }

  const latestDay = days && days.length > 1 ? days[days.length - 2] : days?.[0] ?? '?';
  return {
    generated_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    latest_day: latestDay,
    method: 'live precip centroid within seasonal ITCZ window (Open-Meteo)',
    lon_step: LON_STEP,
    windows: {
      1: axisFor(grid, lons, 1, clim),
      3: axisFor(grid, lons, 3, clim),
      7: axisFor(grid, lons, 7, clim),
    },
  };
}
