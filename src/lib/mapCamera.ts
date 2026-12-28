export interface MapPoint {
  lat: number;
  lon: number;
  /** Streams at this point. */
  weight: number;
}

export interface MapSize {
  width: number;
  height: number;
}

const MAX_LAT = 85;
/** World width in points at the closest zoom: a single city with its surroundings. */
const CLOSEST_WORLD = 150_000;
/** Neither Apple's nor Google's map draws the world narrower than this. */
const FARTHEST_WORLD = 1024;
/** Room for a dot and its name on every side. */
const PADDING = 32;

interface Spot {
  x: number;
  y: number;
  weight: number;
}

/** Web Mercator, with the whole world one unit wide. */
const project = ({ lat, lon, weight }: MapPoint): Spot => {
  const sin = Math.sin((Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180);
  return {
    x: (lon + 180) / 360,
    y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI),
    weight,
  };
};
const latitudeAt = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
const total = (spots: readonly Spot[]) => spots.reduce((sum, spot) => sum + spot.weight, 0);

/**
 * The spots in the busiest stretch of this length, and the shortest such stretch when
 * several hold as many. East and west meet, so along x it may cross the date line.
 */
function busiestStretch(spots: readonly Spot[], axis: 'x' | 'y', length: number): Spot[] {
  const sorted = [...spots].sort((a, b) => a[axis] - b[axis]);
  const line = axis === 'x' ? [...sorted, ...sorted.map((s) => ({ ...s, x: s.x + 1 }))] : sorted;
  let best: Spot[] = [];
  let bestSize = Infinity;
  sorted.forEach((start, i) => {
    const held = line
      .slice(i, i + sorted.length)
      .filter((spot) => spot[axis] - start[axis] <= length);
    const size = (held[held.length - 1]?.[axis] ?? 0) - start[axis];
    const gain = total(held) - total(best);
    if (gain > 0 || (gain === 0 && size < bestSize)) {
      best = held;
      bestSize = size;
    }
  });
  return best;
}

/**
 * Where to center the map and how wide the world is drawn there, in points, so a view of
 * this size shows every stream. The map can only zoom out so far; past that it shows the
 * busiest part of the world, and `outside` counts the streams left out.
 */
export function fitCamera(points: readonly MapPoint[], { width, height }: MapSize) {
  const room = { x: Math.max(1, width - PADDING * 2), y: Math.max(1, height - PADDING * 2) };
  const all = points.map(project);
  const spots = busiestStretch(
    busiestStretch(all, 'x', Math.min(1, room.x / FARTHEST_WORLD)),
    'y',
    room.y / FARTHEST_WORLD
  );
  const box = (axis: 'x' | 'y') => {
    const at = spots.map((spot) => spot[axis]);
    const min = Math.min(...at);
    return { size: Math.max(...at) - min, center: (min + Math.max(...at)) / 2 };
  };
  const x = box('x');
  const y = box('y');
  const longitude = x.center * 360 - 180;
  return {
    latitude: latitudeAt(y.center),
    longitude: longitude > 180 ? longitude - 360 : longitude,
    world: Math.min(CLOSEST_WORLD, room.x / x.size, room.y / y.size),
    outside: total(all) - total(spots),
  };
}

/** Google draws the world 256 dp wide at zoom 0. */
export const googleZoom = (world: number) => Math.log2(world / 256);

/**
 * expo-maps turns an Apple zoom into a region 360 / 2^zoom degrees on both sides, and
 * MapKit zooms out until the region fits the shorter side of the view.
 */
export const appleZoom = (world: number, latitude: number, { width, height }: MapSize) =>
  Math.log2(world / Math.min(width, height * Math.cos((latitude * Math.PI) / 180)));
