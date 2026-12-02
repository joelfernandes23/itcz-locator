import { readFile } from 'node:fs/promises';

const path = process.argv[2] ?? 'frontend/data/itcz.json';
const data = JSON.parse(await readFile(path, 'utf8'));

function validTimestamp(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().replace('.000Z', 'Z') === value;
}

if (!validTimestamp(data?.generated_utc)) {
  throw new Error('generated_utc must be a valid UTC timestamp');
}

if (typeof data.latest_day !== 'string' ||
    !validTimestamp(`${data.latest_day}T00:00:00Z`) ||
    data.latest_day >= data.generated_utc.slice(0, 10)) {
  throw new Error('latest_day must be a valid date before generation');
}

if (data.lon_step !== 5 || typeof data.method !== 'string' || !data.method.trim()) {
  throw new Error('Expected a 5-degree longitude grid and a method description');
}

for (const days of [1, 3, 7]) {
  const axis = data.windows?.[days];
  if (!Array.isArray(axis) || axis.length < 2) {
    throw new Error(`Expected at least two points in the ${days}-day window`);
  }

  let previousLongitude = -Infinity;
  for (const point of axis) {
    if (!Array.isArray(point) || point.length !== 2) {
      throw new Error(`Expected [longitude, latitude] in the ${days}-day window`);
    }
    const [longitude, latitude] = point;
    if (!Number.isFinite(longitude) || longitude < -180 || longitude >= 180 ||
        longitude % data.lon_step !== 0 || longitude <= previousLongitude ||
        !Number.isFinite(latitude) || latitude < -20 || latitude > 32.5) {
      throw new Error(`Invalid or out-of-order point in the ${days}-day window`);
    }
    previousLongitude = longitude;
  }
}

console.log(`Validated ${path} (observations through ${data.latest_day})`);
