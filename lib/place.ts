import list from './cities.json';

/** City names come from GeoNames (CC BY 4.0), kept inside the app so nobody's position is sent to another company. Each row: name, latitude, longitude, thousands of people. */
const CITIES = list as unknown as Record<string, [string, number, number, number][]>;
const rad = (d: number) => (d * Math.PI) / 180;
function km(a: number, b: number, c: number, d: number) {
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The city a position is in or near. Big cities reach further, so a suburb gives the city people would name. */
export function cityAt(lat: unknown, lon: unknown): { city: string; country: string } | null {
  if (typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  let best: { city: string; code: string } | null = null, least = 150;
  for (const [code, cities] of Object.entries(CITIES)) for (const [city, a, b, people] of cities) {
    if (Math.abs(a - lat) > 2) continue;
    const far = km(lat, lon, a, b) - Math.sqrt(people) / 5;
    if (far < least) { least = far; best = { city, code }; }
  }
  return best && { city: best.city, country: new Intl.DisplayNames(['en'], { type: 'region' }).of(best.code) ?? best.code };
}
