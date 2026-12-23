// North America's climate and land use: where it is dry, farmed, wooded or bare, as weights 0..1 for planet.js (colours, biomes, landUse) and
// terrain.js (plants). The canyon country has its own file (canyon.js), the mountains theirs (ranges.js), rivers and lakes theirs (inland.js).
// Boxes are [lat a, lat b, lon a, lon b, how much]. Callers hand in latitude and longitude already nudged by noise (zoneLL), so borders wander.
import { smooth } from './ridges.js';

const soft = (v, a, b, e) => smooth(a - e, a + e, v) * (1 - smooth(b - e, b + e, v));
const most = (list, lat, lon, e) => { let m = 0; for (const [a, b, c, d, k = 1] of list) if (lat > a - e && lat < b + e && lon > c - e && lon < d + e) m = Math.max(m, k * soft(lat, a, b, Math.min(e, (b - a) * 0.3)) * soft(lon, c, d, Math.min(e, (d - c) * 0.3))); return m; };
export const inNorth = (lat, lon) => lat > 7 && lon > -170 && lon < -50 && !(lat < 12.5 && lon > -77);   // North and Central America, without Colombia

// Dry grass and sagebrush: the Great Basin, the uplands of the Southwest and northern Mexico, the Columbia and Snake plains, and, fainter,
// California's golden hills and the short-grass plains under the Rockies.
const WEST = [[33.4, 43.4, -119.7, -111.6], [22.4, 37.4, -113, -102.4], [42.8, 47.6, -120.6, -117.4, 0.9], [42.2, 44, -117, -112, 0.85], [34, 39.8, -122.9, -119.0, 0.55], [31, 48.8, -106.2, -101, 0.55]];
export const dryWest = (lat, lon) => (lon > -124 && lon < -100 && lat > 21 && lat < 50 ? most(WEST, lat, lon, 1.2) : 0);
// The Cascades catch the rain: between them and the sea the land stays green. Climate borders wander by a few degrees, mountains do not, so this
// takes the true place, while dryWest above gets the wandering one.
export const rainSide = (lat, lon) => 1 - smooth(40.5, 43, lat) * (1 - smooth(-121.8, -120.7, lon));
// Open grassland: few trees, tall grass. The Great Plains and the Prairies.
const PLAINS = [[31.5, 53.4, -105.5, -96.8], [36.5, 46, -100, -92.5, 0.6]];
export const prairie = (lat, lon) => (lon > -109 && lon < -90 && lat > 29 && lat < 56 ? most(PLAINS, lat, lon, 1.6) : 0);

export const FARMS = [
  [37.4, 44.8, -100.2, -82.6],      // the Corn Belt
  [49.3, 53.6, -113.6, -97.2],      // the Canadian Prairies
  [33.4, 48.9, -103.2, -97],        // wheat on the Great Plains
  [35.7, 39.8, -121.8, -119.6],     // California's Central Valley
  [31.8, 36.6, -92.2, -89.4],       // the Mississippi Delta
  [42.7, 46.3, -82, -71.8],         // Ontario and the Saint Lawrence
  [19.6, 21.8, -103.2, -99.4],      // the Bajío
  [45.6, 47.8, -119.9, -116.9],     // the Palouse
  [31.8, 36.4, -83.4, -77.4],       // the coastal plain of Georgia and the Carolinas
  [29.6, 33.4, -98.8, -95],         // Texas
  [21, 23.2, -83, -76.4],           // Cuba
];
export const farmNorth = (lat, lon) => most(FARMS, lat, lon, 0.9);
const WOODS = [
  [40.4, 59.6, -138, -121.3],       // the rainforest of the Pacific Northwest
  [49.2, 61, -127, -54],            // the great pine forest of Canada
  [54, 64.5, -152, -122, 0.8],      // … and of the Yukon and Alaska
  [30.4, 48.8, -93.4, -64.5],       // the East, from Louisiana to New England
  [43.4, 52, -68, -52.4],           // Nova Scotia, New Brunswick and Newfoundland
  [25.2, 31, -86, -79.8, 0.7],      // Florida
  [42.6, 52, -118, -109.6],         // the northern Rockies
  [36.4, 41.6, -108.6, -104.8, 0.8], // Colorado
  [36.3, 41.2, -121.4, -119.2],     // the Sierra Nevada's western slopes
  [15.8, 21.6, -98.4, -92.6], [7, 20.4, -92.8, -77.2],   // the rainforest of southern Mexico, Yucatán and Central America
];
export const woodsNorth = (lat, lon) => most(WOODS, lat, lon, 1.1);

// Which trees a place has: 'west' tall conifers, 'taiga', 'east' leafy woods (with red maples in New England), 'south' oaks and palms, 'jungle', 'plains'.
export function woodsKind(lat, lon) {
  if (lat < 21.5) return 'jungle';
  if (lon < -103 && lat > 34) return 'west';
  if (lat > 47.5) return 'taiga';
  if (lat < 31.5) return 'south';
  return 'east';
}
export const maples = (lat, lon) => soft(lat, 40.5, 48, 1.5) * soft(lon, -86, -64, 3);   // where the leaves turn red
