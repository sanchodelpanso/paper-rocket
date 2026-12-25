// The mountains of North America, Europe, Asia, Africa, the Arctic and Antarctica, grown with the same ridge generator as the Andes (ridges.js):
// chains of summits along the real ranges, side ranges, volcanoes and lone peaks. The Andes keep their own file (andes.js),
// since one of their valleys is composed by hand after a picture; everything here is laid out by rule from the lines below.
//
// Each field is a flat map of its own (metres about its middle, true to scale within about 2%), so ranges near the poles are
// not squeezed. Around every line lies a belt of mountain country: there the valley floors stand `lift` metres above the
// plains and are nearly level. Baked with the Andes by tools/terrain/bake.mjs: bake again after changing anything here.
import { R, GROWN } from './size.js';
import { Net, Relief, rng, noise, shards, smooth, clamp } from './ridges.js';
import { placeClears } from './places.js';
import { canyonAt } from './canyon.js';

const D2R = Math.PI / 180, RE = R, M = RE * D2R;   // metres per degree

// Lines: p [lat, lon]…, amp: height of the summits over the valley floor (m), w: half width of the belt (degrees), lift (m), tone: the stone, 0 warm
// brown … 1 grey granite, kind: alps (default), basin (dry, narrow ranges), old (low wooded ridges), fangs (needles of rock out of the ice).
// shore: how near the sea summits may stand (m, 44), room: how far from other crests, rivers and lakes (m).
// peaks: single great mountains [lat, lon, height, tone?]; horns: lone four-sided ones, steep to the tip [lat, lon, height, turn]; cones: volcanoes
// [lat, lon, height]; clear: kept free of walls [lat, lon, metres]; sea: how near the water the rock starts and where it has its full height (m, [3, 44]).
// bend: how much the chains swing about their lines (1).
// scale: a field drawn smaller: crests, gaps and buttresses shrink with it (the Alps are a third as wide as the Rockies), all numbers here stay metres.
// valleys: kept open like a river's, [lat, lon, width of the floor]….
const PO = [[44.95, 7.45, 50], [45.1, 8.2, 80], [45.15, 9.3, 130], [45.0, 10.8, 130], [45.1, 12.1, 120]];   // the plain of the Po, wide open to the sea: lat, lon, width (m)
const FIELDS = [
  { name: 'west', at: [41.5, -113.5], seed: 101, fill: 900, tops: [34, 66], lines: [
    { p: [[48.9, -113.9], [47.4, -113.0], [46.0, -113.6], [44.6, -112.6]], amp: 80, w: 1.5, lift: 19, tone: 0.7 },                  // the Rockies of Montana
    { p: [[46.9, -115.4], [45.6, -115.0], [44.2, -115.2], [43.7, -114.5]], amp: 72, w: 1.3, lift: 18, tone: 0.7 },                  // Bitterroot, Sawtooth
    { p: [[45.2, -110.4], [44.2, -109.8], [43.5, -110.4], [42.8, -109.4], [42.3, -108.6]], amp: 88, w: 1.3, lift: 20, tone: 0.6 },   // Yellowstone, Tetons, Wind River
    { p: [[45.0, -107.7], [43.9, -107.0]], amp: 62, w: 0.9, lift: 12, tone: 0.6 },                                                  // Bighorns
    { p: [[41.3, -106.1], [40.3, -105.8], [39.3, -105.9], [38.4, -105.7], [37.4, -105.4], [36.3, -105.5], [35.5, -105.7]], amp: 90, w: 1.4, lift: 21, tone: 0.45 },   // Front Range, Sangre de Cristo
    { p: [[40.7, -107.3], [39.3, -107.2], [38.4, -107.0], [37.6, -107.7]], amp: 94, w: 1.4, lift: 21, tone: 0.45 },                  // Sawatch, San Juan
    { p: [[42.2, -111.6], [40.8, -111.5], [39.8, -111.4], [38.9, -111.6]], amp: 72, w: 1.0, lift: 14, tone: 0.4 },                  // Wasatch
    { p: [[40.8, -110.8], [40.8, -109.5]], amp: 70, w: 0.9, lift: 14, tone: 0.4 },                                                  // Uinta
    { p: [[49.0, -121.2], [47.6, -121.1], [46.4, -121.5], [45.0, -121.8], [43.6, -122.1], [42.2, -122.2], [40.8, -121.6]], amp: 36, w: 1.0, lift: 9, tone: 0.75, kind: 'old' },   // the Cascades' wooded ridge
    { p: [[39.9, -120.8], [38.9, -120.0], [37.9, -119.4], [37.1, -118.8], [36.3, -118.3], [35.5, -118.4]], amp: 96, w: 1.2, lift: 17, tone: 0.95 },   // Sierra Nevada
    { p: [[41.3, -115.4], [40.1, -115.5]], amp: 46, w: 0.8, lift: 8, tone: 0.1, kind: 'basin' },                                    // the ranges of Nevada
    { p: [[39.7, -117.2], [38.5, -117.4]], amp: 48, w: 0.8, lift: 8, tone: 0.1, kind: 'basin' },
    { p: [[39.4, -114.3], [38.2, -114.4]], amp: 46, w: 0.8, lift: 8, tone: 0.1, kind: 'basin' },
    { p: [[41.0, -118.3], [40.1, -118.5]], amp: 42, w: 0.8, lift: 8, tone: 0.1, kind: 'basin' },
    { p: [[36.9, -117.0], [35.9, -116.9]], amp: 52, w: 0.8, lift: 4, tone: 0, kind: 'basin' },                                      // round Death Valley
    { p: [[34.9, -115.4], [33.9, -115.8]], amp: 38, w: 0.7, lift: 4, tone: 0, kind: 'basin' },
    { p: [[34.5, -118.0], [34.1, -116.9], [33.4, -116.5]], amp: 44, w: 0.7, lift: 6, tone: 0.2, kind: 'basin' },                    // San Gabriel, San Jacinto
    { p: [[34.6, -110.9], [33.8, -109.5], [33.1, -108.4]], amp: 42, w: 0.9, lift: 10, tone: 0.1, kind: 'basin' },                   // Mogollon
    { p: [[33.6, -105.8], [32.6, -105.7]], amp: 46, w: 0.8, lift: 9, tone: 0.1, kind: 'basin' },                                    // Sacramento
  ], cones: [[48.78, -121.8, 84], [46.85, -121.75, 112], [46.15, -122.35, 62], [45.37, -121.7, 94], [44.6, -121.85, 72], [44.0, -121.7, 76], [41.4, -122.2, 108], [40.45, -121.5, 72], [35.4, -111.7, 64]],   // Baker, Rainier, St Helens, Hood, Jefferson, Sisters, Shasta, Lassen, San Francisco Peaks
    peaks: [[47.8, -123.65, 62, 0.7], [47.45, -123.2, 50, 0.7], [43.95, -103.7, 36, 0.8], [44.25, -103.95, 30, 0.8]],                // Olympic Mountains, Black Hills
    clear: [[37.8, -122.4, 110], [40.8, -112.1, 70], [39.75, -104.6, 85], [47.6, -122.4, 60], [38.0, -110.2, 60]] },

  { name: 'canada', at: [55.5, -124], seed: 137, fill: 900, tops: [34, 66], lines: [
    { p: [[49.2, -114.4], [50.4, -115.4], [51.4, -116.4], [52.4, -117.7], [53.3, -119.2], [54.6, -121.0], [56.0, -122.9], [57.6, -124.6], [59.3, -126.0]], amp: 98, w: 1.5, lift: 20, tone: 0.9 },   // the Canadian Rockies
    { p: [[49.4, -117.4], [50.8, -118.0], [52.2, -119.4]], amp: 78, w: 1.3, lift: 18, tone: 0.8 },                                   // Selkirks
    { p: [[49.8, -122.4], [50.7, -124.0], [51.7, -125.3], [52.9, -127.0], [54.4, -128.7], [56.0, -130.2], [57.6, -132.2], [59.0, -134.2]], amp: 90, w: 1.4, lift: 15, tone: 0.95 },   // Coast Mountains
    { p: [[55.4, -127.2], [57.0, -128.3], [58.6, -129.9]], amp: 66, w: 1.2, lift: 16, tone: 0.85 },                                  // Skeena
    { p: [[50.2, -127.0], [49.4, -125.5]], amp: 46, w: 0.7, lift: 7, tone: 0.8, shore: 24 },                                         // Vancouver Island
    { p: [[61.0, -126.4], [62.6, -128.4], [63.8, -130.4], [64.9, -132.8]], amp: 72, w: 1.5, lift: 15, tone: 0.8 },                   // Mackenzie Mountains
  ], clear: [[49.25, -123.1, 60], [51.05, -113.6, 60]] },

  { name: 'alaska', at: [63.5, -147], seed: 163, fill: 700, tops: [30, 60], lines: [
    { p: [[58.7, -137.2], [59.8, -139.2], [60.5, -141.0], [61.3, -142.8]], amp: 116, w: 1.3, lift: 14, tone: 0.95, shore: 26 },      // St Elias
    { p: [[61.0, -144.6], [61.3, -146.6], [61.2, -148.4]], amp: 74, w: 1.0, lift: 10, tone: 0.95, shore: 26 },                       // Chugach
    { p: [[62.5, -143.8], [63.3, -145.8], [63.5, -148.2], [62.9, -151.6], [62.0, -153.0], [60.9, -153.6]], amp: 94, w: 1.4, lift: 15, tone: 0.95 },   // the Alaska Range
    { p: [[68.8, -142.6], [68.5, -146.4], [68.0, -150.2], [68.1, -154.0], [68.3, -157.8], [68.2, -161.0]], amp: 70, w: 1.5, lift: 13, tone: 0.75 },   // Brooks Range
    { p: [[64.6, -137.4], [65.1, -140.4]], amp: 46, w: 1.1, lift: 10, tone: 0.6 },                                                   // Ogilvie
  ], cones: [[59.4, -153.4, 62], [58.3, -155.0, 54], [57.1, -157.0, 50], [56.1, -159.4, 52], [55.4, -161.9, 54]],                    // the volcanoes of the Alaska Peninsula
    peaks: [[63.07, -150.4, 158, 1], [60.55, -140.4, 148, 1]], clear: [[61.2, -150.1, 80], [64.8, -147.8, 60]] },                    // Denali, Mount Logan

  { name: 'mexico', at: [21.5, -100], seed: 181, fill: 260, tops: [26, 50], lines: [
    { p: [[30.4, -108.9], [28.4, -108.0], [26.4, -106.9], [24.4, -105.5], [22.8, -104.4]], amp: 62, w: 1.3, lift: 18, tone: 0.1 },   // Sierra Madre Occidental
    { p: [[26.6, -101.6], [25.3, -100.7], [23.8, -99.9], [22.2, -99.4], [20.8, -98.5]], amp: 62, w: 1.1, lift: 17, tone: 0.25 },     // Sierra Madre Oriental
    { p: [[18.3, -101.6], [17.4, -99.2], [17.0, -96.9]], amp: 48, w: 0.9, lift: 12, tone: 0.1 },                                     // Sierra Madre del Sur
    { p: [[31.1, -115.6], [29.7, -114.7]], amp: 40, w: 0.6, lift: 6, tone: 0.1, kind: 'basin', shore: 26 },                          // Baja California
  ], cones: [[19.5, -103.6, 66], [18.7, -97.95, 92], [19.05, -97.25, 100], [15.0, -91.7, 56], [14.6, -90.6, 50], [13.7, -88.6, 42], [12.9, -86.3, 40], [10.1, -83.9, 48], [8.8, -82.5, 46]],   // Colima, Popocatépetl, Orizaba and the volcanoes of Central America
    clear: [[19.4, -99.1, 105], [25.6, -103.4, 50]] },

  { name: 'east', at: [41.5, -76], seed: 199, fill: 0, lines: [
    { p: [[34.7, -84.2], [35.6, -83.3], [36.3, -81.9], [37.6, -79.7], [38.7, -78.4], [39.7, -77.5]], amp: 38, w: 0.9, lift: 6, tone: 0.8, kind: 'old' },   // Smokies, Blue Ridge
    { p: [[36.6, -83.9], [37.7, -81.6], [39.0, -79.9], [40.4, -78.7], [41.4, -77.2], [41.9, -75.4]], amp: 30, w: 0.9, lift: 6, tone: 0.8, kind: 'old' },   // the ridges behind it
    { p: [[43.9, -74.3], [44.4, -73.9]], amp: 36, w: 0.8, lift: 5, tone: 0.9, kind: 'old' },                                         // Adirondacks
    { p: [[42.9, -72.9], [44.4, -72.7]], amp: 32, w: 0.6, lift: 5, tone: 0.9, kind: 'old' },                                         // Green Mountains
    { p: [[44.1, -71.5], [45.2, -70.4], [46.0, -69.2]], amp: 42, w: 0.7, lift: 5, tone: 0.9, kind: 'old' },                          // White Mountains
    { p: [[47.6, -68.2], [48.8, -66.2]], amp: 30, w: 0.7, lift: 5, tone: 0.9, kind: 'old' },                                         // Gaspé
  ], clear: [[40.7, -74.0, 80], [38.9, -77.0, 50]] },

  { name: 'arctic', at: [74, -62], seed: 223, fill: 160, tops: [26, 48], sea: [3, 26], lines: [
    { p: [[58.4, -63.0], [59.7, -64.2]], amp: 48, w: 0.8, lift: 7, tone: 0.9, shore: 26 },                                          // Torngat
    { p: [[66.7, -64.6], [68.3, -68.0], [70.1, -71.2], [72.0, -76.6]], amp: 58, w: 1.1, lift: 8, tone: 0.9, shore: 26 },             // Baffin Island
    { p: [[78.7, -79.8], [80.3, -77.4], [81.7, -74.5]], amp: 56, w: 1.1, lift: 8, tone: 0.9, shore: 26 },                            // Ellesmere
    { p: [[82.4, -84.0], [82.6, -76.0]], amp: 50, w: 0.8, lift: 8, tone: 0.9, shore: 20 },
    { p: [[79.2, -91.0], [80.7, -92.2]], amp: 42, w: 0.8, lift: 6, tone: 0.9, shore: 20 },                                           // Axel Heiberg
    { p: [[68.5, -31.2], [69.5, -27.4]], amp: 66, w: 0.9, lift: 0, tone: 0.9, shore: 20, kind: 'fangs' },                            // Greenland's east coast
    { p: [[71.4, -26.6], [72.7, -26.0], [74.4, -23.6], [76.2, -22.6]], amp: 60, w: 1.0, lift: 0, tone: 0.9, shore: 20 },
    { p: [[61.0, -46.0], [62.8, -43.0], [65.0, -40.6]], amp: 50, w: 0.8, lift: 0, tone: 0.9, shore: 20, kind: 'fangs' },
    { p: [[70.6, -52.4], [72.6, -54.4]], amp: 46, w: 0.7, lift: 0, tone: 0.9, shore: 18 },
  ] },

  { name: 'antarctica', at: [-90, 0], seed: 241, fill: 420, tops: [26, 54], sea: [3, 26], lines: [
    { p: [[-70.8, 165.6], [-72.4, 167.0], [-74.2, 162.8], [-76.2, 161.0], [-78.2, 160.4], [-79.9, 158.0], [-81.4, 158.8], [-82.8, 162.0], [-83.9, 166.6], [-84.9, 174.0], [-85.6, -176], [-86.1, -162], [-86.4, -147], [-85.8, -130]], amp: 88, w: 1.6, tone: 0.55 },   // the Transantarctic Mountains
    { p: [[-85.4, -92], [-84.6, -68], [-83.6, -56], [-82.4, -48]], amp: 58, w: 1.0, tone: 0.55 },                                    // Pensacola
    { p: [[-80.6, -30], [-80.3, -19]], amp: 44, w: 0.8, tone: 0.55 },                                                                 // Shackleton Range
    { p: [[-77.4, -87.4], [-78.5, -85.8], [-79.7, -83.4]], amp: 96, w: 1.2, tone: 0.7 },                                              // Ellsworth Mountains
    { p: [[-64.2, -59.6], [-65.3, -62.4], [-66.6, -64.8], [-68.2, -66.6], [-69.9, -66.0], [-71.6, -64.6], [-73.4, -63.8], [-74.9, -66.4]], amp: 66, w: 1.0, tone: 0.85, shore: 16 },   // the Antarctic Peninsula
    { p: [[-69.7, -71.0], [-71.3, -71.8]], amp: 50, w: 0.8, tone: 0.85, shore: 16 },                                                  // Alexander Island
    { p: [[-71.7, -3.0], [-72.3, 1.6], [-71.9, 6.4], [-71.7, 11.4], [-71.5, 14.6]], amp: 70, w: 1.0, tone: 0.35, kind: 'fangs' },      // Queen Maud Land's needles
    { p: [[-72.0, 21.8], [-72.1, 26.8]], amp: 62, w: 0.9, tone: 0.35 },                                                               // Sør Rondane
    { p: [[-72.4, 31.2], [-71.6, 36.0]], amp: 44, w: 0.8, tone: 0.35, kind: 'fangs' },
    { p: [[-70.4, 64.4], [-72.0, 65.6], [-73.6, 64.4]], amp: 48, w: 0.9, tone: 0.3 },                                                 // Prince Charles Mountains
    { p: [[-67.2, 51.0], [-67.9, 56.4]], amp: 36, w: 0.7, tone: 0.4, shore: 20 },                                                     // Enderby Land
    { p: [[-77.4, -145.4], [-77.2, -152.6]], amp: 40, w: 0.8, tone: 0.5 },                                                            // Ford Ranges
  ], cones: [[-77.5, 167.4, 92], [-77.05, -126.1, 86], [-76.4, -125.4, 62], [-76.3, -112.1, 60], [-75.3, -110.6, 48], [-76.05, -136.0, 58], [-73.4, -126.4, 52]],   // Erebus, Sidley and the volcanoes of Marie Byrd Land
    peaks: [[-78.5, -86.2, 138, 0.7], [-84.4, 165.4, 124, 0.55], [-71.85, 8.3, 96, 0.35]], clear: [[-63.4, -57.0, 60]] },              // Vinson, Kirkpatrick, Ulvetanna; Base Esperanza

  // Europe. Its ranges are small on this planet (the Alps are 770 m long, the Pyrenees 380), so they are drawn at about half the scale.
  { name: 'alps', at: [46.4, 10.2], seed: 307, scale: 0.52, bend: 0.35, reach: 0.5, fill: 900, tops: [26, 52], lines: [
    { p: [[44.15, 7.3], [44.55, 6.8], [45.1, 6.85], [45.6, 7.0]], amp: 74, w: 0.85, lift: 13, tone: 0.7 },                          // Maritime, Cottian and Graian Alps
    { p: [[45.9, 7.4], [45.95, 8.2], [46.4, 8.9], [46.48, 9.7], [46.58, 10.4], [46.85, 11.2], [46.95, 12.2], [46.95, 13.2], [47.1, 14.2], [47.4, 15.3]], amp: 90, w: 1.1, lift: 16, tone: 0.8 },   // the main crest, from Monte Rosa to Styria
    { p: [[46.55, 7.2], [46.65, 7.9], [46.95, 8.6], [47.2, 9.2]], amp: 78, w: 0.75, lift: 12, tone: 0.9 }, { p: [[47.3, 10.0], [47.55, 10.9], [47.62, 11.7]], amp: 70, w: 0.7, lift: 12, tone: 0.9 }, { p: [[47.55, 12.5], [47.55, 13.3], [47.7, 14.2]], amp: 56, w: 0.5, lift: 11, tone: 0.9 },   // the Bernese and the northern limestone Alps
    { p: [[45.95, 10.3], [46.0, 10.8]], amp: 60, w: 0.6, lift: 12, tone: 0.45 }, { p: [[46.2, 11.6], [46.35, 12.4], [46.4, 13.5]], amp: 72, w: 0.75, lift: 14, tone: 0.3, kind: 'fangs' },   // Adamello; the pale towers of the Dolomites
    { p: [[44.8, 6.0], [45.2, 5.95], [45.7, 6.15]], amp: 50, w: 0.5, lift: 9, tone: 0.75 },                                          // Vercors, Chartreuse
    { p: [[46.2, 5.7], [46.75, 6.2], [47.2, 6.9], [47.4, 7.6]], amp: 24, w: 0.4, lift: 5, tone: 0.8, kind: 'old', room: 26 },         // Jura
    { p: [[44.0, 3.6], [44.6, 3.5], [45.3, 3.3]], amp: 26, w: 0.55, lift: 8, tone: 0.6, kind: 'old', room: 34 },                      // Cévennes, Massif Central
  ], cones: [[45.35, 2.75, 34], [45.05, 2.7, 30]], peaks: [[45.72, 6.9, 126, 0.95]], horns: [[45.82, 7.95, 104, 0.5]],                 // the Auvergne's volcanoes; Mont Blanc; the Matterhorn
    valleys: [[[46.24, 7.0, 24], [46.22, 7.45, 20], [46.35, 8.1, 18], [46.62, 8.7, 14], [46.84, 9.4, 20], [47.1, 9.55, 22], [47.5, 9.6, 28]], [[46.95, 10.2, 13], [47.15, 10.7, 18], [47.28, 11.4, 24], [47.45, 12.1, 22], [47.8, 12.15, 28]],   // Valais and the young Rhine; the Inn
      [[46.5, 11.1, 16], [46.05, 11.1, 20], [45.6, 10.95, 26]], [[47.28, 12.4, 15], [47.32, 13.1, 18], [47.5, 14.0, 18], [47.75, 14.9, 22]], PO],   // the Adige; Salzach and Enns; the Po
    clear: [[47.45, 8.5, 50], [48.1, 11.6, 60], [43.85, 5.45, 50], [46.2, 6.1, 20]] },

  { name: 'mitte', at: [49.8, 11.5], seed: 311, scale: 0.5, fill: 0, lines: [   // the low wooded mountains round Germany and Bohemia
    { p: [[48.6, 7.05], [47.8, 6.9]], amp: 20, w: 0.42, lift: 4, tone: 0.8, kind: 'old' }, { p: [[48.8, 8.35], [47.8, 8.15]], amp: 22, w: 0.45, lift: 5, tone: 0.8, kind: 'old' },       // Vosges, Black Forest
    { p: [[49.6, 12.6], [48.6, 13.9]], amp: 24, w: 0.45, lift: 6, tone: 0.8, kind: 'old' }, { p: [[50.3, 12.3], [50.8, 13.9]], amp: 18, w: 0.42, lift: 5, tone: 0.8, kind: 'old' },         // Bohemian Forest, Ore Mountains
    { p: [[50.85, 15.2], [50.3, 16.7], [49.9, 17.4]], amp: 28, w: 0.5, lift: 6, tone: 0.8, kind: 'old' }, { p: [[51.85, 10.1], [51.65, 11.0]], amp: 20, w: 0.42, lift: 4, tone: 0.8, kind: 'old' },   // Giant Mountains, Harz
    { p: [[50.85, 10.3], [50.4, 11.3]], amp: 16, w: 0.42, lift: 4, tone: 0.8, kind: 'old' }, { p: [[50.4, 6.4], [50.0, 5.4]], amp: 15, w: 0.45, lift: 4, tone: 0.8, kind: 'old' },          // Thuringian Forest, Ardennes
  ] },

  { name: 'iberia', at: [40.6, -2.5], seed: 313, scale: 0.55, fill: 200, tops: [20, 40], sea: [3, 30], lines: [
    { p: [[43.05, -1.7], [42.85, -0.4], [42.65, 0.7], [42.55, 1.7], [42.4, 2.7]], amp: 74, w: 0.75, lift: 12, tone: 0.8, shore: 24 },  // Pyrenees
    { p: [[42.95, -6.9], [43.1, -5.4], [43.05, -3.9]], amp: 50, w: 0.55, lift: 9, tone: 0.85, shore: 22 },                           // Cantabrian Mountains
    { p: [[40.25, -6.0], [40.55, -4.7], [41.1, -3.4]], amp: 44, w: 0.5, lift: 9, tone: 0.55 },                                       // Sistema Central
    { p: [[37.0, -4.0], [37.2, -2.5]], amp: 60, w: 0.5, lift: 9, tone: 0.45, shore: 20 },                                            // Sierra Nevada
    { p: [[42.0, -3.1], [41.35, -1.9]], amp: 32, w: 0.5, lift: 8, tone: 0.3, kind: 'basin' }, { p: [[40.8, -1.7], [40.1, -0.8]], amp: 36, w: 0.5, lift: 8, tone: 0.3, kind: 'basin' },   // Sistema Ibérico
    { p: [[36.75, -5.4], [36.95, -4.6]], amp: 28, w: 0.4, lift: 5, tone: 0.4, kind: 'basin', shore: 18 }, { p: [[38.4, -5.9], [38.5, -4.4], [38.4, -3.2]], amp: 17, w: 0.4, lift: 5, tone: 0.5, kind: 'old', room: 26 },   // Ronda, Sierra Morena
    { p: [[39.7, 2.55], [39.95, 3.1]], amp: 22, w: 0.4, lift: 2, tone: 0.45, kind: 'basin', shore: 8, room: 20 },                     // Majorca
    { p: [[40.3, -7.8], [40.45, -7.3]], amp: 32, w: 0.45, lift: 6, tone: 0.7, kind: 'old' },                                         // Serra da Estrela
  ], clear: [[40.4, -3.7, 50]] },

  { name: 'italy', at: [41.6, 12.8], seed: 317, scale: 0.52, fill: 160, tops: [18, 34], sea: [2, 22], lines: [
    { p: [[44.45, 8.9], [44.2, 10.3], [43.95, 11.6]], amp: 42, w: 0.5, lift: 7, tone: 0.6, shore: 18 },                              // the Apennines, north to south
    { p: [[43.5, 12.3], [42.7, 13.2], [42.1, 13.8], [41.5, 14.4]], amp: 56, w: 0.55, lift: 9, tone: 0.55 }, { p: [[40.95, 15.2], [40.3, 15.9], [39.9, 16.2]], amp: 40, w: 0.5, lift: 7, tone: 0.5, shore: 18 },
    { p: [[39.45, 16.4], [38.9, 16.5], [38.25, 16.05]], amp: 28, w: 0.4, lift: 5, tone: 0.6, kind: 'old', shore: 15, room: 28 },      // Calabria
    { p: [[42.6, 8.95], [42.1, 9.05], [41.6, 9.15]], amp: 44, w: 0.42, lift: 5, tone: 0.45, shore: 13 },                              // Corsica
    { p: [[40.8, 9.25], [40.1, 9.4], [39.4, 9.4]], amp: 26, w: 0.42, lift: 5, tone: 0.5, kind: 'old', shore: 14, room: 28 },          // Sardinia
    { p: [[37.85, 13.1], [37.9, 14.4]], amp: 24, w: 0.4, lift: 5, tone: 0.4, kind: 'old', shore: 14, room: 28 },                      // Sicily
  ], cones: [[37.75, 14.85, 62], [41.0, 14.72, 40]], clear: [[41.9, 12.5, 40], [43.77, 11.25, 30]] },                                // Etna, Vesuvius

  { name: 'balkans', at: [44, 21.5], seed: 331, scale: 0.55, fill: 420, tops: [20, 40], sea: [2, 22], lines: [
    { p: [[49.35, 18.7], [49.2, 19.8], [49.15, 20.6]], amp: 64, w: 0.55, lift: 11, tone: 0.9 },                                     // Tatra
    { p: [[49.4, 21.4], [48.9, 22.6], [48.2, 24.1], [47.4, 25.1], [46.6, 25.8], [46.0, 26.2]], amp: 34, w: 0.75, lift: 8, tone: 0.8, kind: 'old' }, { p: [[48.7, 21.4], [47.8, 23.6], [46.9, 24.8]], amp: 26, w: 0.6, lift: 7, tone: 0.8, kind: 'old' },   // the wooded Carpathians
    { p: [[45.55, 26.0], [45.6, 24.7], [45.4, 23.5], [45.2, 22.6]], amp: 62, w: 0.65, lift: 11, tone: 0.8 },                         // the southern Carpathians
    { p: [[46.8, 22.9], [46.3, 23.0]], amp: 28, w: 0.5, lift: 6, tone: 0.8, kind: 'old' },                                           // Apuseni
    { p: [[45.5, 14.6], [44.7, 15.4], [44.0, 16.5], [43.5, 17.7], [43.0, 18.7], [42.5, 19.9], [41.8, 20.6]], amp: 50, w: 0.75, lift: 9, tone: 0.5, shore: 17 },   // the Dinaric Alps
    { p: [[40.9, 20.5], [40.0, 21.1], [39.1, 21.5], [38.6, 22.1]], amp: 48, w: 0.6, lift: 9, tone: 0.45, shore: 16 },                 // Pindus
    { p: [[38.0, 22.2], [37.0, 22.35]], amp: 40, w: 0.45, lift: 5, tone: 0.45, shore: 12 },                                          // the Peloponnese
    { p: [[43.4, 22.8], [42.8, 24.3], [42.75, 26.2]], amp: 34, w: 0.5, lift: 8, tone: 0.7, kind: 'old', room: 34 },                   // the Balkan Mountains
    { p: [[42.1, 23.3], [41.6, 24.5], [41.5, 25.4]], amp: 54, w: 0.55, lift: 10, tone: 0.7 },                                        // Rila, Rhodope
    { p: [[35.35, 23.8], [35.2, 24.85], [35.1, 25.8]], amp: 34, w: 0.4, lift: 3, tone: 0.4, kind: 'basin', shore: 11 },               // Crete
  ], peaks: [[40.1, 22.15, 62, 0.55]], clear: [[44.8, 20.5, 40], [42.7, 23.35, 24], [38.0, 23.75, 34]] },                            // Mount Olympus

  { name: 'scandes', at: [64.5, 13.5], seed: 337, scale: 0.58, fill: 700, tops: [20, 42], sea: [0.5, 11], lines: [
    { p: [[59.1, 6.6], [59.6, 7.4], [60.1, 8.3]], amp: 44, w: 0.8, lift: 8, tone: 0.95, shore: 11 },                                 // the ridges between Norway's fjords
    { p: [[60.7, 5.4], [60.8, 6.6], [60.8, 7.9], [60.8, 9.0]], amp: 54, w: 0.75, lift: 9, tone: 0.95, shore: 11 },
    { p: [[61.5, 5.2], [61.7, 6.3], [61.75, 7.3], [61.65, 8.5]], amp: 62, w: 0.8, lift: 9, tone: 0.95, shore: 11 },
    { p: [[62.8, 6.8], [62.8, 8.1], [62.5, 9.3], [62.0, 10.2]], amp: 56, w: 0.8, lift: 9, tone: 0.95, shore: 11 },
    { p: [[63.0, 11.8], [64.2, 13.3], [65.2, 14.4], [66.2, 15.2], [67.1, 16.4], [67.9, 17.9], [68.5, 19.2], [69.0, 20.8]], amp: 52, w: 0.95, lift: 9, tone: 0.95, shore: 13 },   // the spine of Scandinavia
    { p: [[65.3, 12.8], [66.0, 13.2], [66.7, 13.9], [67.4, 14.9]], amp: 40, w: 0.6, lift: 4, tone: 0.95, shore: 9 },                  // Helgeland
    { p: [[69.15, 18.7], [69.55, 19.7]], amp: 46, w: 0.5, lift: 4, tone: 0.95, kind: 'fangs', shore: 7 }, { p: [[69.7, 21.2], [70.05, 22.4]], amp: 36, w: 0.5, lift: 4, tone: 0.95, kind: 'fangs', shore: 7 },   // Lyngen, Finnmark
    { p: [[67.9, 12.95], [68.15, 13.8], [68.3, 14.7], [68.65, 15.4]], amp: 38, w: 0.42, lift: 1, tone: 0.95, kind: 'fangs', shore: 5, room: 18 },   // Lofoten
    { p: [[69.2, 17.2], [69.75, 18.4]], amp: 34, w: 0.42, lift: 1, tone: 0.95, kind: 'fangs', shore: 5, room: 20 },                  // Senja, Kvaløya
  ], clear: [[59.9, 10.75, 50]] },

  { name: 'britain', at: [55, -4.5], seed: 347, scale: 0.5, fill: 0, sea: [1, 16], lines: [
    { p: [[58.4, -4.8], [57.7, -5.0], [57.1, -5.2]], amp: 34, w: 0.55, lift: 5, tone: 0.85, kind: 'old', shore: 10 }, { p: [[57.6, -4.3], [58.2, -4.1]], amp: 24, w: 0.4, lift: 4, tone: 0.85, kind: 'old', shore: 12 },   // the Highlands
    { p: [[56.3, -4.9], [56.6, -4.2], [57.1, -3.2]], amp: 36, w: 0.6, lift: 6, tone: 0.85, kind: 'old', shore: 11 },                  // Grampians, Cairngorms
    { p: [[55.1, -4.5], [55.5, -3.0]], amp: 20, w: 0.42, lift: 4, tone: 0.8, kind: 'old', shore: 14 }, { p: [[55.0, -2.5], [54.1, -2.2], [53.2, -1.85]], amp: 20, w: 0.42, lift: 4, tone: 0.7, kind: 'old' },   // Southern Uplands, Pennines
    { p: [[54.55, -3.35], [54.4, -3.0]], amp: 30, w: 0.4, lift: 3, tone: 0.85, kind: 'old', shore: 10, room: 16 },                    // the Lake District
    { p: [[53.1, -3.95], [52.5, -3.65], [51.85, -3.5]], amp: 32, w: 0.5, lift: 5, tone: 0.8, kind: 'old', shore: 11 },                 // Wales
    { p: [[52.0, -9.8], [51.9, -8.9]], amp: 26, w: 0.4, lift: 3, tone: 0.8, kind: 'old', shore: 8, room: 24 }, { p: [[53.2, -6.4], [52.8, -6.5]], amp: 24, w: 0.4, lift: 3, tone: 0.8, kind: 'old', shore: 8, room: 24 },   // Kerry, Wicklow
    { p: [[53.6, -9.7], [53.4, -9.3]], amp: 22, w: 0.4, lift: 2, tone: 0.85, kind: 'old', shore: 7, room: 20 }, { p: [[55.05, -7.9], [54.7, -8.2]], amp: 22, w: 0.4, lift: 2, tone: 0.85, kind: 'old', shore: 7, room: 20 },   // Connemara, Donegal
  ] },

  { name: 'caucasus', at: [40.5, 40], seed: 349, scale: 0.6, reach: 0.5, fill: 900, tops: [24, 48], sea: [3, 28], lines: [
    { p: [[43.9, 39.8], [43.4, 41.6], [42.9, 43.4], [42.5, 45.0], [41.9, 46.7], [41.1, 48.4]], amp: 88, w: 0.95, lift: 15, tone: 0.8, shore: 24 },   // the Caucasus
    { p: [[41.5, 42.4], [40.9, 44.4], [39.8, 45.7], [39.0, 46.6]], amp: 42, w: 0.75, lift: 11, tone: 0.35, kind: 'basin' },           // the Lesser Caucasus
    { p: [[40.65, 41.4], [40.5, 39.3], [40.8, 37.6]], amp: 48, w: 0.65, lift: 10, tone: 0.7, shore: 24 }, { p: [[41.2, 33.6], [41.2, 31.9], [40.6, 30.6]], amp: 28, w: 0.5, lift: 7, tone: 0.7, kind: 'old', shore: 18, room: 34 },   // the Pontic Mountains
    { p: [[37.0, 29.2], [37.0, 31.1], [36.8, 32.7], [37.5, 34.6], [38.2, 36.4], [38.4, 38.8]], amp: 50, w: 0.7, lift: 11, tone: 0.35, shore: 18 },   // Taurus
    { p: [[44.6, 33.8], [44.75, 34.7]], amp: 20, w: 0.4, lift: 3, tone: 0.5, kind: 'old', shore: 8, room: 22 }, { p: [[34.95, 32.6], [34.9, 33.1]], amp: 26, w: 0.4, lift: 3, tone: 0.6, kind: 'old', shore: 10, room: 24 },   // Crimea, Troodos
  ], cones: [[39.7, 44.25, 90], [38.55, 35.45, 52]], peaks: [[43.3, 42.45, 130, 0.9]], clear: [[41.7, 44.8, 30], [40.2, 44.5, 30], [39.95, 32.85, 40]] },   // Ararat, Erciyes; Elbrus

  { name: 'urals', at: [60, 59.5], seed: 353, scale: 0.7, fill: 0, lines: [
    { p: [[67.4, 65.6], [65.6, 61.6], [64.0, 59.6], [61.5, 59.2], [58.5, 59.2], [56.0, 59.2], [54.0, 58.4]], amp: 30, w: 0.8, lift: 6, tone: 0.85, kind: 'old' },
  ] },

  { name: 'iceland', at: [64.9, -18.8], seed: 359, scale: 0.5, fill: 60, tops: [14, 26], sea: [0.5, 9], lines: [
    { p: [[65.6, -23.6], [66.1, -22.5]], amp: 26, w: 0.5, lift: 4, tone: 0.85, kind: 'basin', shore: 6 }, { p: [[65.6, -22.2], [65.9, -21.8]], amp: 22, w: 0.42, lift: 4, tone: 0.85, kind: 'basin', shore: 6 },   // the Westfjords
    { p: [[66.05, -18.8], [65.4, -18.7]], amp: 38, w: 0.5, lift: 5, tone: 0.85, shore: 8 }, { p: [[65.7, -14.5], [65.2, -14.4], [64.6, -14.9]], amp: 36, w: 0.45, lift: 4, tone: 0.85, shore: 8 },   // Tröllaskagi, the East Fjords
  ], cones: [[63.98, -19.8, 40], [65.05, -16.75, 38], [64.83, -23.35, 38], [65.75, -16.6, 24]], peaks: [[63.98, -16.65, 52, 0.85]] },  // Hekla, Askja, Snæfellsjökull, Krafla; Öræfajökull over the great glacier

  // Asia. The roof of the world at full scale, everything east and south of it smaller. Its volcanoes are the smooth ones below (VOLCANOES).
  { name: 'himalaya', at: [32, 86], seed: 401, fill: 620, tops: [32, 62], lines: [
    { p: [[35.2, 74.5], [33.9, 76.2], [32.3, 78.2], [30.7, 79.9], [29.4, 82.0], [28.5, 84.0], [28.0, 86.2], [27.8, 88.2], [28.0, 90.4], [28.2, 92.6], [28.9, 94.6], [29.5, 95.6]], amp: 118, w: 1.45, lift: 25, tone: 0.75 },   // the Great Himalaya
    { p: [[36.5, 74.0], [35.9, 76.2], [35.0, 77.8], [34.3, 79.2]], amp: 118, w: 1.2, lift: 30, tone: 0.85 },                          // the Karakoram
    { p: [[36.7, 73.0], [36.0, 71.2], [35.3, 69.4], [34.7, 67.4], [34.4, 65.4]], amp: 76, w: 1.15, lift: 20, tone: 0.45 },            // the Hindu Kush
    { p: [[36.7, 76.2], [36.2, 78.8], [35.9, 81.2], [36.4, 84.0], [36.3, 87.5], [35.8, 91.0], [35.5, 94.5], [34.7, 98.0]], amp: 74, w: 1.2, lift: 34, tone: 0.45 },   // the Kunlun
    { p: [[37.5, 84.8], [38.4, 88.0], [39.2, 92.0], [39.3, 95.5], [38.9, 98.2], [37.9, 101.0]], amp: 58, w: 0.95, lift: 24, tone: 0.35 },   // Altyn Tagh, Qilian
    { p: [[33.6, 81.0], [33.3, 84.5], [33.6, 88.5], [33.6, 92.2], [33.3, 95.2]], amp: 38, w: 2.7, lift: 40, tone: 0.3, kind: 'basin' },   // the high plain of Tibet
    { p: [[31.7, 80.8], [30.9, 83.4], [30.2, 86.2], [30.2, 89.4], [30.5, 92.2], [30.5, 94.8]], amp: 64, w: 1.05, lift: 37, tone: 0.45 },   // Gangdise, Nyenchen Tanglha
    { p: [[31.6, 96.6], [29.8, 97.9], [28.4, 98.7], [27.0, 99.0], [25.8, 99.2]], amp: 70, w: 1.05, lift: 28, tone: 0.55 },             // the long ridges of the Hengduan
    { p: [[32.4, 99.3], [30.6, 100.2], [29.2, 100.6], [27.9, 100.5]], amp: 66, w: 1.05, lift: 28, tone: 0.55 },
    { p: [[33.0, 102.6], [31.3, 102.7], [29.7, 101.9], [28.4, 102.3]], amp: 76, w: 0.95, lift: 22, tone: 0.8 },
    { p: [[34.2, 97.0], [33.6, 99.6], [33.7, 101.4]], amp: 38, w: 1.4, lift: 34, tone: 0.3, kind: 'basin' },                          // Bayan Har
  ], peaks: [[27.99, 86.93, 178, 0.85], [35.88, 76.51, 164, 0.9], [27.7, 88.3, 146, 0.8], [35.24, 74.5, 150, 0.8], [28.7, 83.5, 142, 0.8], [29.6, 95.1, 132, 0.8], [29.6, 101.9, 126, 0.9], [31.35, 81.2, 78, 0.6]],   // Everest, K2, Kangchenjunga, Nanga Parbat, Dhaulagiri, Namcha Barwa, Minya Konka, Kailash
    clear: [[29.65, 91.1, 48], [27.6, 85.3, 34], [34.1, 74.7, 58], [34.5, 69.2, 40], [33.2, 85.6, 120], [32.6, 88.8, 120], [34.4, 88.2, 90], [33.0, 92.4, 110], [34.6, 82.6, 80], [34.2, 91.6, 80]] },   // Lhasa, Kathmandu, Kashmir, Kabul; wide open plain

  { name: 'tienshan', at: [44.5, 84], seed: 409, fill: 420, tops: [28, 54], lines: [
    { p: [[42.5, 74.2], [42.5, 77.0], [42.3, 79.8], [42.7, 82.4], [43.2, 85.2], [43.6, 88.2]], amp: 86, w: 1.15, lift: 18, tone: 0.7 },   // the Tien Shan
    { p: [[40.3, 74.2], [40.9, 76.6], [41.5, 79.0]], amp: 64, w: 0.95, lift: 18, tone: 0.5 }, { p: [[42.4, 71.2], [41.5, 72.4]], amp: 46, w: 0.75, lift: 10, tone: 0.6 },   // Kokshaal; Chatkal
    { p: [[43.7, 89.4], [43.3, 93.2]], amp: 50, w: 0.75, lift: 10, tone: 0.4 },                                                       // Bogda, Barkol
    { p: [[39.4, 70.8], [38.8, 72.4], [37.8, 73.4], [37.2, 74.4]], amp: 90, w: 1.25, lift: 26, tone: 0.65 }, { p: [[39.4, 67.6], [39.5, 69.6]], amp: 56, w: 0.75, lift: 13, tone: 0.5 },   // the Pamir, Turkestan
    { p: [[50.3, 87.0], [49.2, 87.8], [48.2, 88.9], [47.0, 90.6], [45.8, 93.0], [45.1, 96.0]], amp: 68, w: 1.1, lift: 14, tone: 0.75 },   // the Altai
    { p: [[47.3, 81.4], [47.2, 84.0]], amp: 34, w: 0.7, lift: 8, tone: 0.3, kind: 'basin' }, { p: [[44.8, 78.8], [45.2, 81.2]], amp: 48, w: 0.75, lift: 10, tone: 0.6 },   // Tarbagatai, Dzungarian Alatau
    { p: [[51.4, 89.4], [52.4, 92.6], [53.0, 95.0]], amp: 46, w: 0.95, lift: 9, tone: 0.8 }, { p: [[52.8, 97.2], [52.0, 100.0], [51.7, 102.2]], amp: 54, w: 1.0, lift: 10, tone: 0.8 },   // the Sayan
    { p: [[47.8, 97.0], [47.0, 100.2]], amp: 38, w: 1.1, lift: 13, tone: 0.5, kind: 'basin' }, { p: [[44.9, 98.6], [43.7, 102.6]], amp: 32, w: 0.7, lift: 8, tone: 0.1, kind: 'basin' },   // Khangai, the Gobi Altai
  ], peaks: [[42.05, 80.1, 122, 0.9], [38.9, 72.0, 122, 0.8], [49.8, 86.6, 98, 0.9], [38.28, 75.1, 112, 0.8]],                          // Pobeda, Somoni, Belukha, Muztagh Ata
    clear: [[43.3, 76.9, 56], [42.9, 74.6, 40], [43.8, 87.6, 44], [41.3, 69.3, 60]] },                                                   // Almaty, Bishkek, Ürümqi, Tashkent

  { name: 'siberia', at: [62, 135], seed: 419, fill: 520, tops: [22, 42], sea: [3, 30], lines: [
    { p: [[71.0, 127.8], [68.6, 129.2], [66.2, 130.8], [64.2, 133.6], [62.9, 137.0], [62.0, 140.0]], amp: 54, w: 1.15, lift: 9, tone: 0.8 },   // Verkhoyansk
    { p: [[69.2, 137.5], [67.2, 141.5], [65.4, 145.0], [63.8, 148.6], [62.6, 152.0]], amp: 60, w: 1.2, lift: 11, tone: 0.8 },           // Chersky
    { p: [[62.6, 155.4], [63.8, 159.0], [65.5, 163.0]], amp: 38, w: 0.95, lift: 7, tone: 0.8 }, { p: [[61.4, 168.6], [62.2, 172.0], [62.8, 175.6]], amp: 46, w: 0.9, lift: 7, tone: 0.85, shore: 24 },   // Kolyma, Koryak
    { p: [[67.6, 171.0], [66.9, 177.2]], amp: 36, w: 0.95, lift: 6, tone: 0.85, shore: 24 },                                          // Chukotka
    { p: [[52.6, 157.0], [54.8, 158.0], [56.8, 159.3], [58.6, 161.0]], amp: 46, w: 0.75, lift: 8, tone: 0.8, shore: 22 },               // the middle of Kamchatka
    { p: [[56.3, 118.0], [56.0, 122.0], [55.8, 126.0], [56.0, 130.0]], amp: 48, w: 1.1, lift: 10, tone: 0.8 }, { p: [[56.6, 135.0], [58.4, 138.0], [60.0, 141.2]], amp: 46, w: 0.85, lift: 7, tone: 0.8, shore: 24 },   // Stanovoy, Dzhugdzhur
    { p: [[53.6, 109.4], [55.0, 110.9], [56.1, 112.6]], amp: 50, w: 0.85, lift: 9, tone: 0.8 }, { p: [[53.6, 106.0], [54.8, 108.0], [56.0, 109.2]], amp: 34, w: 0.6, lift: 7, tone: 0.8, room: 46 }, { p: [[51.2, 103.6], [51.3, 105.6]], amp: 42, w: 0.6, lift: 8, tone: 0.8, room: 50 },   // round Lake Baikal
    { p: [[69.7, 91.8], [68.8, 94.6], [67.5, 97.4]], amp: 34, w: 1.4, lift: 11, tone: 0.7 }, { p: [[74.5, 95.0], [75.2, 102.0], [74.7, 108.0]], amp: 32, w: 0.9, lift: 4, tone: 0.9, shore: 18 },   // Putorana, Byrranga
  ], clear: [[62.0, 129.7, 60]] },                                                                                                    // Yakutsk

  { name: 'amur', at: [46, 127], seed: 421, scale: 0.6, fill: 0, sea: [1, 18], lines: [   // the wooded hills of the north-east
    { p: [[43.7, 133.8], [45.6, 136.2], [48.0, 138.6], [50.0, 139.6]], amp: 30, w: 0.8, lift: 6, tone: 0.7, kind: 'old', shore: 12 }, { p: [[47.2, 142.6], [49.5, 143.0], [51.2, 143.1]], amp: 24, w: 0.42, lift: 4, tone: 0.7, kind: 'old', shore: 9 },   // Sikhote-Alin, Sakhalin
    { p: [[52.4, 123.4], [50.0, 121.0], [47.2, 120.2], [44.6, 118.4]], amp: 25, w: 0.95, lift: 7, tone: 0.7, kind: 'old' }, { p: [[49.5, 128.0], [48.2, 130.2]], amp: 18, w: 0.7, lift: 5, tone: 0.7, kind: 'old' },   // the Khingan
    { p: [[43.6, 129.6], [42.2, 127.9], [41.1, 126.2]], amp: 28, w: 0.85, lift: 6, tone: 0.7, kind: 'old' }, { p: [[40.6, 128.2], [39.2, 127.2], [38.0, 128.2], [36.9, 128.8], [35.6, 128.9]], amp: 30, w: 0.5, lift: 5, tone: 0.8, kind: 'old', shore: 10 }, { p: [[36.6, 127.9], [35.4, 127.5]], amp: 24, w: 0.4, lift: 4, tone: 0.8, kind: 'old', shore: 10 },   // Changbai, Korea
    { p: [[50.0, 112.0], [52.2, 114.0], [53.6, 116.4]], amp: 24, w: 0.9, lift: 7, tone: 0.7, kind: 'old' }, { p: [[48.4, 107.6], [49.4, 110.0]], amp: 24, w: 0.8, lift: 7, tone: 0.7, kind: 'old' },   // Yablonovy, Khentii
  ] },

  { name: 'china', at: [29, 111], seed: 431, scale: 0.6, bend: 0.6, fill: 160, tops: [18, 34], sea: [1, 18], lines: [
    { p: [[34.2, 104.6], [33.9, 107.4], [33.8, 110.4]], amp: 58, w: 0.7, lift: 11, tone: 0.75 }, { p: [[32.3, 107.4], [31.7, 109.6]], amp: 34, w: 0.7, lift: 9, tone: 0.7, kind: 'old' },   // Qinling, Daba
    { p: [[39.0, 113.8], [36.8, 113.5], [35.4, 112.7]], amp: 36, w: 0.55, lift: 9, tone: 0.4, kind: 'basin' }, { p: [[40.2, 114.0], [40.75, 116.0], [40.7, 117.6], [40.4, 119.3]], amp: 25, w: 0.6, lift: 7, tone: 0.6, kind: 'old', shore: 10 },   // Taihang; the hills the Great Wall runs over
    { p: [[38.4, 111.3], [36.4, 111.1]], amp: 22, w: 0.5, lift: 7, tone: 0.4, kind: 'old' }, { p: [[25.4, 112.0], [25.0, 114.6]], amp: 24, w: 0.6, lift: 5, tone: 0.7, kind: 'old' },   // Lüliang, Nanling
    { p: [[28.2, 118.6], [26.6, 117.4], [25.3, 116.3]], amp: 28, w: 0.7, lift: 6, tone: 0.7, kind: 'old', shore: 12 }, { p: [[29.9, 117.8], [30.2, 118.6]], amp: 40, w: 0.42, lift: 7, tone: 0.8, kind: 'fangs', room: 24 }, { p: [[31.3, 115.2], [30.9, 116.2]], amp: 22, w: 0.5, lift: 5, tone: 0.7, kind: 'old' },   // Wuyi, Huangshan, Dabie
    { p: [[28.6, 108.6], [27.0, 109.6]], amp: 24, w: 0.6, lift: 8, tone: 0.7, kind: 'old' }, { p: [[27.4, 103.6], [25.6, 103.4]], amp: 28, w: 0.8, lift: 13, tone: 0.6, kind: 'old' }, { p: [[24.8, 101.0], [23.2, 102.7], [22.3, 103.8]], amp: 36, w: 0.75, lift: 9, tone: 0.6, kind: 'old' },   // Wuling, Wumeng, Ailao
    { p: [[24.6, 121.35], [23.5, 121.05], [22.8, 120.8]], amp: 48, w: 0.4, lift: 4, tone: 0.75, shore: 9 }, { p: [[19.1, 109.5], [18.8, 109.8]], amp: 24, w: 0.4, lift: 3, tone: 0.7, kind: 'old', shore: 10 },   // Taiwan, Hainan
  ], peaks: [[36.3, 117.1, 42, 0.8]], clear: [[39.9, 116.4, 40], [34.3, 108.9, 30], [25.0, 102.7, 30]] },                             // Mount Tai; Beijing, Xi'an, Kunming

  { name: 'japan', at: [38, 138.5], seed: 433, scale: 0.46, bend: 0.4, fill: 50, tops: [14, 26], sea: [0.5, 11], lines: [
    { p: [[36.9, 137.65], [36.3, 137.55], [35.75, 137.4]], amp: 44, w: 0.42, lift: 7, tone: 0.85, shore: 10 }, { p: [[40.5, 140.8], [39.2, 140.75], [38.1, 140.3], [37.1, 139.6]], amp: 25, w: 0.42, lift: 4, tone: 0.8, kind: 'old', shore: 9 },   // the Japanese Alps, the Ou Mountains
    { p: [[34.3, 135.9], [33.9, 135.8]], amp: 24, w: 0.4, lift: 3, tone: 0.8, kind: 'old', shore: 8 }, { p: [[35.2, 134.2], [34.9, 132.6]], amp: 20, w: 0.38, lift: 4, tone: 0.8, kind: 'old', shore: 8 }, { p: [[33.8, 133.8], [33.65, 132.9]], amp: 26, w: 0.34, lift: 3, tone: 0.8, kind: 'old', shore: 7 },   // Kii, Chugoku, Shikoku
    { p: [[43.2, 142.8], [42.4, 143.0]], amp: 42, w: 0.4, lift: 5, tone: 0.85, shore: 10 }, { p: [[32.9, 131.0], [32.1, 131.0]], amp: 24, w: 0.38, lift: 4, tone: 0.8, kind: 'old', shore: 8 }, { p: [[44.2, 143.2], [43.4, 144.2]], amp: 20, w: 0.4, lift: 4, tone: 0.8, kind: 'old', shore: 8 },   // Hidaka, Kyushu, the east of Hokkaido
  ], peaks: [[43.65, 142.85, 50, 0.85]], clear: [[35.85, 138.7, 60], [35.0, 135.75, 26]] },                                           // Daisetsu; Fuji's place, Kyoto

  { name: 'persia', at: [31, 53], seed: 439, scale: 0.62, bend: 0.5, fill: 420, tops: [18, 34], sea: [1, 20], lines: [
    { p: [[37.2, 44.8], [35.6, 46.4], [33.9, 48.4], [32.3, 50.2], [30.5, 51.8], [29.0, 53.8], [27.9, 56.0]], amp: 46, w: 0.95, lift: 12, tone: 0.25, kind: 'basin', shore: 16 }, { p: [[34.8, 45.9], [33.1, 47.6], [31.6, 49.9], [29.8, 51.4], [28.2, 53.6]], amp: 30, w: 0.5, lift: 8, tone: 0.2, kind: 'basin', shore: 14 },   // the Zagros in its long folds
    { p: [[36.9, 49.2], [36.35, 50.8], [36.0, 52.4], [36.4, 54.2]], amp: 54, w: 0.5, lift: 10, tone: 0.55, shore: 18 }, { p: [[38.8, 56.6], [37.6, 58.6], [36.6, 60.4]], amp: 32, w: 0.55, lift: 9, tone: 0.25, kind: 'basin' }, { p: [[31.6, 55.4], [29.8, 57.0]], amp: 40, w: 0.55, lift: 10, tone: 0.2, kind: 'basin' },   // Elburz, Kopet Dag, Kerman
    { p: [[32.6, 69.8], [30.6, 69.2], [29.2, 67.4], [27.4, 66.6], [25.9, 66.3]], amp: 38, w: 0.6, lift: 9, tone: 0.2, kind: 'basin', shore: 12 }, { p: [[26.6, 59.4], [26.2, 63.0]], amp: 26, w: 0.45, lift: 6, tone: 0.1, kind: 'basin', shore: 12 },   // Sulaiman and Kirthar, Makran
    { p: [[25.9, 56.25], [24.6, 56.35], [23.4, 57.3], [22.9, 58.7]], amp: 40, w: 0.38, lift: 4, tone: 0.3, kind: 'basin', shore: 7 },     // the Hajar of Oman
    { p: [[28.0, 35.7], [26.0, 37.7], [23.4, 39.8], [21.2, 40.8], [19.2, 42.1], [17.2, 43.4], [15.2, 44.0], [13.9, 44.6]], amp: 34, w: 0.55, lift: 11, tone: 0.1, kind: 'basin', shore: 14 }, { p: [[28.9, 33.95], [28.3, 34.05]], amp: 34, w: 0.36, lift: 4, tone: 0.1, kind: 'fangs', shore: 7, room: 20 },   // the Hejaz and Yemen, Sinai
    { p: [[34.4, 36.05], [33.6, 35.75]], amp: 28, w: 0.32, lift: 4, tone: 0.5, kind: 'basin', shore: 8, room: 20 },                     // Lebanon
  ], clear: [[35.7, 51.4, 26], [29.6, 52.5, 26], [32.6, 51.7, 26], [15.4, 44.2, 24]] },                                                 // Tehran, Shiraz, Isfahan, Sana'a

  { name: 'india', at: [16, 78], seed: 443, scale: 0.5, fill: 0, sea: [1, 16], lines: [
    { p: [[20.6, 73.8], [18.4, 73.8], [16.2, 74.1], [14.2, 74.9], [12.4, 75.8], [10.9, 76.6]], amp: 26, w: 0.46, lift: 8, tone: 0.6, kind: 'old', shore: 10 }, { p: [[10.3, 77.1], [9.2, 77.2], [8.7, 77.4]], amp: 30, w: 0.4, lift: 5, tone: 0.7, kind: 'old', shore: 10 },   // the Western Ghats
    { p: [[18.6, 83.2], [17.4, 81.9]], amp: 22, w: 0.6, lift: 6, tone: 0.6, kind: 'old', shore: 12 }, { p: [[15.4, 78.9], [13.6, 79.0], [11.8, 78.3]], amp: 18, w: 0.55, lift: 5, tone: 0.5, kind: 'old' },   // the Eastern Ghats
    { p: [[22.5, 78.6], [21.6, 75.6]], amp: 20, w: 0.5, lift: 6, tone: 0.5, kind: 'old' }, { p: [[24.0, 80.4], [22.9, 77.0]], amp: 15, w: 0.5, lift: 6, tone: 0.5, kind: 'old' }, { p: [[27.4, 75.8], [26.0, 74.2], [24.6, 72.9]], amp: 18, w: 0.4, lift: 4, tone: 0.3, kind: 'old' },   // Satpura, Vindhya, Aravalli
    { p: [[7.2, 80.7], [6.8, 80.8]], amp: 30, w: 0.42, lift: 4, tone: 0.7, kind: 'old', shore: 10 }, { p: [[25.5, 90.6], [25.4, 92.6]], amp: 20, w: 0.45, lift: 6, tone: 0.6, kind: 'old' },   // Ceylon, the Khasi Hills
  ] },

  { name: 'seasia', at: [6, 111], seed: 449, scale: 0.55, fill: 0, sea: [0.5, 13], lines: [
    { p: [[25.8, 94.9], [23.4, 93.6], [21.4, 93.9], [19.2, 94.5]], amp: 32, w: 0.6, lift: 7, tone: 0.6, kind: 'old', shore: 10 }, { p: [[24.4, 98.2], [21.6, 98.4], [19.4, 98.4], [17.2, 98.6]], amp: 27, w: 0.85, lift: 9, tone: 0.6, kind: 'old', shore: 12 }, { p: [[15.6, 98.4], [13.0, 99.1]], amp: 22, w: 0.4, lift: 4, tone: 0.6, kind: 'old', shore: 9 },   // Arakan, Shan, Tenasserim
    { p: [[22.6, 103.7], [21.2, 104.6]], amp: 40, w: 0.55, lift: 9, tone: 0.7, kind: 'old' }, { p: [[19.6, 104.0], [17.6, 105.8], [15.6, 107.5], [13.8, 108.2], [12.3, 108.5]], amp: 30, w: 0.6, lift: 7, tone: 0.7, kind: 'old', shore: 11 },   // Fansipan, the Annamites
    { p: [[5.6, 101.4], [4.2, 101.5], [3.2, 101.9]], amp: 27, w: 0.42, lift: 4, tone: 0.7, kind: 'old', shore: 10 }, { p: [[5.0, 96.2], [3.2, 97.9], [1.0, 99.8], [-1.2, 100.9], [-3.4, 102.6], [-5.0, 104.1]], amp: 30, w: 0.45, lift: 5, tone: 0.6, kind: 'old', shore: 11 },   // Malaya, Sumatra
    { p: [[5.6, 116.1], [4.2, 115.6], [2.6, 114.9], [1.0, 114.0]], amp: 30, w: 0.6, lift: 6, tone: 0.7, kind: 'old', shore: 10 }, { p: [[0.6, 120.4], [-1.6, 120.4], [-3.0, 119.8]], amp: 30, w: 0.36, lift: 4, tone: 0.7, kind: 'old', shore: 8 },   // Borneo, Celebes
    { p: [[18.0, 120.95], [16.6, 120.85]], amp: 34, w: 0.42, lift: 5, tone: 0.7, kind: 'old', shore: 9 }, { p: [[8.3, 125.0], [7.6, 124.9]], amp: 26, w: 0.42, lift: 4, tone: 0.7, kind: 'old', shore: 10 }, { p: [[-9.3, 124.6], [-8.9, 125.8]], amp: 22, w: 0.32, lift: 3, tone: 0.5, kind: 'old', shore: 7 },   // Luzon, Mindanao, Timor
  ], peaks: [[6.0, 116.5, 56, 0.95]] },                                                                                                // Kinabalu

  { name: 'guinea', at: [-5.5, 141.5], seed: 457, scale: 0.66, fill: 120, tops: [18, 32], sea: [1, 18], lines: [
    { p: [[-3.8, 135.9], [-4.1, 137.6], [-4.8, 139.6], [-5.3, 141.8]], amp: 56, w: 0.75, lift: 11, tone: 0.7 }, { p: [[-5.8, 143.8], [-6.4, 145.6], [-7.7, 146.9], [-8.9, 147.8]], amp: 46, w: 0.7, lift: 10, tone: 0.7, shore: 16 },
  ], peaks: [[-4.08, 137.2, 84, 0.9]] },                                                                                              // Puncak Jaya

  // Africa: old mountains, most of them green and round, with a few that everybody knows. (Kilimanjaro and Table Mountain are built by hand: places/.)
  { name: 'maghreb', at: [32.5, -1], seed: 461, scale: 0.6, bend: 0.5, fill: 160, tops: [18, 34], sea: [1, 18], lines: [
    { p: [[30.7, -8.9], [31.05, -7.9], [31.5, -6.7], [32.0, -5.7], [32.5, -4.7]], amp: 62, w: 0.6, lift: 13, tone: 0.3 }, { p: [[29.5, -9.2], [30.1, -7.6], [30.7, -6.3]], amp: 28, w: 0.45, lift: 8, tone: 0.05, kind: 'basin', shore: 14 },   // the High Atlas, the Anti-Atlas
    { p: [[32.9, -5.3], [33.8, -4.2]], amp: 26, w: 0.5, lift: 9, tone: 0.5, kind: 'old' }, { p: [[35.1, -5.3], [34.9, -4.0]], amp: 28, w: 0.42, lift: 5, tone: 0.6, kind: 'old', shore: 10 },   // the cedars of the Middle Atlas, the Rif
    { p: [[36.25, 1.6], [36.45, 4.3], [36.5, 6.4], [36.55, 8.3]], amp: 26, w: 0.42, lift: 5, tone: 0.6, kind: 'old', shore: 9 }, { p: [[32.7, -0.8], [33.8, 2.2], [34.8, 4.8], [35.3, 7.4]], amp: 28, w: 0.45, lift: 8, tone: 0.1, kind: 'basin' },   // the Tell, the Saharan Atlas
  ], peaks: [[31.06, -7.9, 82, 0.35], [36.45, 4.15, 38, 0.8]], clear: [[31.65, -8.0, 34], [34.0, -5.0, 26]],                            // Toubkal, the Djurdjura; Marrakech, Fes
    valleys: [[[31.6, -6.2, 8], [31.35, -5.95, 7], [31.05, -5.7, 14]], [[31.9, -6.5, 10], [31.2, -6.75, 11], [30.9, -6.8, 16]]] },       // the gorges of the Dades and the Ounila

  { name: 'sahara', at: [22, 18], seed: 463, scale: 0.62, bend: 0.6, fill: 160, tops: [16, 32], sea: [1, 18], lines: [
    { p: [[22.8, 5.2], [23.3, 5.7], [23.7, 6.6]], amp: 46, w: 0.75, lift: 11, tone: 0.1, kind: 'fangs' }, { p: [[25.9, 6.9], [25.2, 8.6], [24.4, 10.2]], amp: 28, w: 0.55, lift: 8, tone: 0.05, kind: 'basin' },   // the needles of the Hoggar, the Tassili
    { p: [[17.2, 8.6], [18.9, 8.8]], amp: 36, w: 0.55, lift: 7, tone: 0.1, kind: 'basin' }, { p: [[21.3, 16.8], [20.7, 17.8], [21.4, 18.8]], amp: 44, w: 0.65, lift: 10, tone: 0.1, kind: 'basin' },                   // the Aïr, the Tibesti
    { p: [[17.4, 21.8], [16.7, 23.0]], amp: 24, w: 0.6, lift: 6, tone: 0, kind: 'fangs' }, { p: [[21.9, 24.9], [23.4, 25.9]], amp: 18, w: 0.5, lift: 5, tone: 0, kind: 'basin' },                                   // the sandstone towers of the Ennedi, the Gilf Kebir
    { p: [[27.9, 33.2], [26.0, 33.7], [24.0, 34.7], [21.8, 35.9], [19.6, 36.6], [18.0, 37.6]], amp: 32, w: 0.42, lift: 7, tone: 0.1, kind: 'basin', shore: 12 },                                                // the hills along the Red Sea
  ] },

  { name: 'ethiopia', at: [10, 39], seed: 467, scale: 0.66, bend: 0.6, fill: 200, tops: [16, 32], sea: [1, 18], lines: [
    { p: [[15.2, 38.9], [14.0, 38.9], [13.2, 38.3], [12.2, 38.7], [11.0, 39.5], [9.8, 39.7]], amp: 46, w: 0.85, lift: 22, tone: 0.2, kind: 'basin', shore: 18 }, { p: [[10.9, 37.7], [9.6, 37.3]], amp: 26, w: 0.7, lift: 18, tone: 0.3, kind: 'old' },   // the Simien and Tigray, Choke
    { p: [[9.2, 41.9], [7.9, 40.4], [6.9, 39.6], [6.2, 38.7]], amp: 30, w: 0.7, lift: 17, tone: 0.4, kind: 'old' }, { p: [[8.2, 36.4], [6.3, 36.4]], amp: 24, w: 0.7, lift: 12, tone: 0.5, kind: 'old' },                        // Bale and Arsi, the coffee forests of Kaffa
  ], peaks: [[13.24, 38.35, 70, 0.3]], clear: [[9.0, 38.75, 44], [14.1, 38.7, 26]] },                                                 // Ras Dashen; Addis Ababa, Axum

  { name: 'rift', at: [-4.5, 34], seed: 479, scale: 0.55, bend: 0.5, fill: 60, tops: [16, 30], sea: [1, 14], lines: [
    { p: [[0.95, 30.05], [0.4, 29.9], [0.05, 29.75]], amp: 54, w: 0.34, lift: 8, tone: 0.9, room: 24 }, { p: [[0.4, 36.55], [-0.8, 36.65]], amp: 24, w: 0.4, lift: 9, tone: 0.6, kind: 'old', room: 26 }, { p: [[0.9, 35.5], [-0.8, 35.7]], amp: 18, w: 0.5, lift: 9, tone: 0.6, kind: 'old', room: 26 },   // the Rwenzori, Aberdare, Mau
    { p: [[2.0, 30.6], [0.4, 29.0], [-1.6, 28.6], [-3.4, 28.6], [-5.4, 29.0]], amp: 27, w: 0.5, lift: 8, tone: 0.6, kind: 'old', room: 26 }, { p: [[-1.9, 29.6], [-3.8, 29.8]], amp: 20, w: 0.5, lift: 9, tone: 0.6, kind: 'old', room: 26 },   // the edge of the Congo, the thousand hills of Rwanda and Burundi
    { p: [[-8.8, 33.6], [-9.4, 34.5], [-8.2, 36.0], [-7.0, 37.3], [-5.9, 37.7], [-4.8, 38.4]], amp: 24, w: 0.42, lift: 8, tone: 0.6, kind: 'old' }, { p: [[-10.4, 33.7], [-12.0, 33.7]], amp: 20, w: 0.42, lift: 8, tone: 0.6, kind: 'old', room: 26 },   // the Eastern Arc, Nyika
    { p: [[-15.95, 35.6], [-15.96, 35.68]], amp: 40, w: 0.34, lift: 4, tone: 0.8, kind: 'fangs' }, { p: [[-17.8, 32.9], [-19.9, 32.9]], amp: 26, w: 0.42, lift: 9, tone: 0.6, kind: 'old' },                                          // Mulanje, the highlands of Zimbabwe
  ], peaks: [[0.39, 29.88, 78, 0.95], [-0.15, 37.3, 84, 0.75]], clear: [[-1.3, 36.8, 44]] },                                           // the Rwenzori's summit, Mount Kenya; Nairobi

  { name: 'southafrica', at: [-28, 24], seed: 487, scale: 0.62, bend: 0.5, fill: 120, tops: [16, 30], sea: [1, 18], lines: [
    { p: [[-28.3, 28.9], [-28.9, 29.35], [-29.6, 29.4], [-30.3, 28.8], [-30.9, 27.9]], amp: 52, w: 0.55, lift: 15, tone: 0.3 }, { p: [[-29.1, 28.3], [-30.0, 28.0]], amp: 30, w: 0.5, lift: 15, tone: 0.3, kind: 'basin' },   // the Drakensberg, Lesotho
    { p: [[-24.1, 30.2], [-25.3, 30.6], [-26.4, 31.0]], amp: 23, w: 0.42, lift: 8, tone: 0.5, kind: 'old' }, { p: [[-32.3, 19.1], [-33.0, 19.2], [-33.75, 19.25]], amp: 34, w: 0.36, lift: 6, tone: 0.5, kind: 'basin', shore: 12 },   // the edge over the Lowveld, the mountains behind the Cape
    { p: [[-33.35, 20.9], [-33.4, 22.3], [-33.5, 23.6]], amp: 30, w: 0.3, lift: 6, tone: 0.4, kind: 'basin', shore: 12 }, { p: [[-33.9, 20.6], [-33.85, 22.4], [-33.85, 23.6]], amp: 20, w: 0.28, lift: 4, tone: 0.7, kind: 'old', shore: 8 },   // Swartberg, Outeniqua
    { p: [[-20.4, 14.4], [-22.4, 15.9], [-23.9, 16.2], [-25.6, 16.3]], amp: 26, w: 0.42, lift: 9, tone: 0, kind: 'basin' }, { p: [[-17.2, 13.3], [-18.9, 13.6]], amp: 26, w: 0.45, lift: 7, tone: 0, kind: 'basin' },                    // the edge over the Namib, Kaokoland
    { p: [[-12.4, 14.4], [-14.9, 13.6]], amp: 24, w: 0.45, lift: 9, tone: 0.4, kind: 'old', shore: 12 }, { p: [[-31.9, 22.6], [-31.8, 24.8]], amp: 20, w: 0.4, lift: 7, tone: 0.2, kind: 'basin' },                                  // Angola, the Great Karoo
  ], peaks: [[-21.12, 14.57, 42, 0.05]] },                                                                                             // the Brandberg

  { name: 'westafrica', at: [7, 2], seed: 491, scale: 0.55, fill: 0, sea: [0.5, 13], lines: [
    { p: [[5.2, 9.9], [6.3, 10.5], [7.2, 11.9]], amp: 27, w: 0.5, lift: 8, tone: 0.6, kind: 'old' }, { p: [[10.3, 13.5], [11.0, 13.8]], amp: 26, w: 0.32, lift: 4, tone: 0.3, kind: 'fangs', room: 20 }, { p: [[9.4, 8.8], [10.4, 9.4]], amp: 15, w: 0.5, lift: 8, tone: 0.5, kind: 'old' },   // Cameroon's highlands, the Mandara needles, Jos
    { p: [[10.4, -11.8], [11.8, -12.2]], amp: 20, w: 0.6, lift: 8, tone: 0.5, kind: 'old' }, { p: [[9.0, -10.6], [7.6, -8.5]], amp: 21, w: 0.45, lift: 6, tone: 0.6, kind: 'old' }, { p: [[10.6, 1.3], [8.4, 0.7]], amp: 14, w: 0.36, lift: 4, tone: 0.5, kind: 'old' },   // Fouta Djallon, Nimba, Atakora
    { p: [[1.8, 10.5], [0.1, 10.9]], amp: 17, w: 0.45, lift: 5, tone: 0.6, kind: 'old', shore: 12 }, { p: [[-1.6, 11.8], [-3.0, 12.3], [-4.4, 13.0]], amp: 17, w: 0.42, lift: 5, tone: 0.6, kind: 'old', shore: 12 },   // the Crystal Mountains, Chaillu and Mayombe
  ] },

  { name: 'madagascar', at: [-19, 47], seed: 499, scale: 0.55, fill: 0, sea: [0.5, 13], lines: [
    { p: [[-14.0, 49.0], [-15.6, 49.1]], amp: 27, w: 0.45, lift: 6, tone: 0.6, kind: 'old', shore: 9 }, { p: [[-17.0, 48.2], [-18.8, 47.7], [-20.6, 47.2], [-22.4, 47.0], [-24.0, 46.8]], amp: 23, w: 0.7, lift: 11, tone: 0.5, kind: 'old', shore: 12 },
  ], peaks: [[-22.2, 46.9, 42, 0.7]] },                                                                                                // Andringitra
];

// Volcanoes in one smooth sweep from the plain to the crater, with gullies washed down their sides: Fuji, Kamchatka's, the chain of Java, Africa's. lat, lon, height, radius at
// the foot, radius of the crater (m), kind: 0 bare dark stone with snow, 1 green to near the top, 2 the same standing in the sea; how much lower than elsewhere snow lies (m).
const VOLCANOES = [
  [35.85, 138.7, 76, 106, 3.6, 0, 34],                                                                                    // Fuji
  [56.1, 160.4, 98, 118, 4, 0, 16], [54.7, 160.1, 64, 76, 2.4, 0, 8], [53.4, 158.5, 58, 70, 3, 0, 8],                       // Klyuchevskaya, Kronotsky, Koryaksky
  [35.95, 52.15, 98, 104, 3.6, 0, 14], [42.0, 128.05, 42, 72, 13, 0, 12],                                                  // Damavand; Paektu with the lake in its crater
  [42.85, 140.8, 34, 44, 3, 0, 6], [39.85, 140.98, 34, 48, 3, 1, 0], [32.95, 131.1, 27, 46, 8, 1, 0], [31.95, 130.8, 30, 36, 3, 1, 0], [33.37, 126.55, 26, 36, 4, 1, 0],   // Yotei, Iwate, Aso, Kirishima, Halla
  [13.3, 123.5, 44, 84, 2.4, 1, 0], [15.2, 120.45, 28, 58, 5, 1, 0], [7.0, 125.3, 36, 76, 3, 1, 0],                         // Mayon, Pinatubo, Apo
  [-6.85, 107.1, 30, 64, 4, 1, 0], [-7.25, 109.1, 32, 66, 3, 1, 0], [-7.5, 110.5, 35, 70, 2.6, 1, 0], [-7.95, 112.9, 38, 74, 2.8, 1, 0], [-8.0, 114.05, 30, 52, 6, 1, 0],   // Java: Gede, Slamet, Merapi, Semeru, Raung
  [-8.35, 115.4, 31, 64, 3.4, 1, 0], [-8.45, 116.45, 32, 62, 6, 1, 0], [-8.4, 117.95, 26, 58, 9, 1, 0], [-8.65, 121.3, 24, 44, 4, 1, 0], [-6.05, 105.4, 24, 30, 2.6, 2, 0],   // Agung, Rinjani, Tambora, Flores, Krakatoa
  [-1.8, 101.4, 34, 62, 3, 1, 0], [3.1, 98.4, 28, 52, 3, 1, 0], [-5.2, 151.2, 28, 48, 3, 1, 0], [1.4, 124.9, 22, 36, 3, 1, 0],   // Kerinci, Sinabung, New Britain, Manado
  [-0.15, 37.3, 36, 112, 6, 1, 0], [1.15, 34.55, 30, 88, 13, 1, 0], [-2.75, 35.95, 40, 42, 3, 0, 0],                        // Mount Kenya's green shoulders (its jagged peak: `rift` above), Elgon, Ol Doinyo Lengai
  [-1.5, 29.2, 44, 52, 9, 1, 0], [-1.4, 29.5, 56, 58, 3, 1, 0], [-1.36, 29.8, 46, 50, 3, 1, 0],                              // the Virungas: Nyiragongo, Karisimbi, Muhabura
  [4.25, 9.25, 62, 88, 4, 1, 0], [3.6, 8.72, 36, 42, 3, 1, 0], [19.8, 18.5, 46, 72, 12, 0, 0], [12.95, 24.25, 38, 66, 9, 0, 0],   // Mount Cameroon, Bioko, Emi Koussi in the Tibesti, Jebel Marra
  [28.27, -16.6, 54, 46, 3, 0, 0], [14.95, -24.35, 36, 28, 5, 1, 0], [-11.7, 43.35, 30, 32, 5, 1, 0], [-21.1, 55.55, 42, 42, 4, 1, 0],   // the Teide, Fogo, Karthala, Réunion
].map(([lat, lon, h, r, c, kind, drop], i) => ({ lat, lon, h, r, c, kind, drop, cl: Math.cos(lat * D2R), seed: 71 + i, n: 9 + (i * 5) % 5, la: 1.35 * r / M, lo: 1.35 * r / M / Math.cos(lat * D2R) }));
export const burns = (lat, lon) => lat < 58 && (lon > 50 || (lon > -27 && lat < 36));   // where such volcanoes stand: Asia and Africa
const _v = { V: null, d: 0, a: 0 };
function volcanoNear(lat, lon) {   // the one a place belongs to (the nearest, for its size), how far its middle is (m) and in which direction, or null. The answer is reused.
  let best = 9;
  for (const V of VOLCANOES) { const y = lat - V.lat, x = lon - V.lon; if (y > V.la || y < -V.la || x > V.lo || x < -V.lo) continue; const e = x * M * V.cl, n = y * M, d = Math.hypot(e, n); if (d / V.r >= best) continue; best = d / V.r; _v.V = V; _v.d = d; _v.a = Math.atan2(n, e); }
  return best < 9 ? _v : null;
}
function cone({ V, d, a }) {   // its height over the plain (m)
  const t = d / V.r + 0.05 * noise(Math.cos(a) * 2.1, Math.sin(a) * 2.1, V.seed) * smooth(0.2, 0.8, d / V.r); if (t >= 1) return 0;
  const rim = V.c / V.r, h = q => V.h * (0.86 * (1 - q) ** 2 + 0.14 * (1 - q)), g = Math.cos(a * V.n + 2.4 * noise(Math.cos(a) * 3 + t * 2, Math.sin(a) * 3, V.seed + 1)) * 0.6 + Math.cos(a * V.n * 2.3 + 5 * t) * 0.4;
  return Math.max(0, h(Math.max(t, rim)) + g * V.h * 0.05 * smooth(rim * 1.5, 0.35, t) * (1 - t) - (t < rim ? (rim - t) * V.r * 0.95 : 0) + (t < rim * 1.7 ? 0.8 * noise(a * 2.6, 3, V.seed + 2) : 0));
}
// How much a place belongs to a bare volcano (painted as plain dark stone), and how much lower the snow lies there (m).
export function volcanoLook(lat, lon, out = [0, 0]) { const v = volcanoNear(lat, lon); if (!v || v.V.kind) { out[0] = out[1] = 0; return out; } const k = 1 - smooth(0.85, 1.15, v.d / v.V.r); out[0] = k; out[1] = k * v.V.drop; return out; }
// The bare summit of the other, green volcanoes (0..1), and −1 on the green slopes below it; 0 elsewhere.
export function volcanoTop(lat, lon) {
  if (!burns(lat, lon)) return 0; const v = volcanoNear(lat, lon); if (!v) return 0; const t = v.d / v.V.r + 0.09 * noise(Math.cos(v.a) * 3.4, Math.sin(v.a) * 3.4, v.V.seed + 5); if (t >= 1) return 0;
  return v.V.kind ? (t < 0.36 ? 1 - smooth(0.16, 0.36, t) : -1) || -1 : 1 - smooth(0.6, 0.95, t);
}
export function seaCone(lat, lon) { const v = volcanoNear(lat, lon); return v && v.V.kind === 2 ? cone(v) - 6 : -99; }   // one that stands in the sea: its height over the water

const STYLE = {   // how a chain is built, and how far apart its summits stand
  alps: { step: [58, 92], make: r => ({ face: r.in(1.1, 1.5), gap: [22, 44], saddle: [0.56, 0.84], tip: 6, wander: 0.08, lean: r.in(-0.28, 0.28) }) },
  basin: { step: [48, 76], make: r => ({ face: r.in(0.95, 1.25), gap: [20, 38], saddle: [0.6, 0.86], tip: 4, wander: 0.08, lean: r.in(-0.3, 0.3) }) },
  old: { step: [96, 150], make: r => ({ face: r.in(0.46, 0.6), gap: [58, 96], saddle: [0.72, 0.94], tip: 0, wander: 0.1, lean: r.in(-0.25, 0.25), spur: false, slabs: 0.01, rib: [0.7, 0.9], flare: 0 }) },
  fangs: { step: [34, 58], make: r => ({ face: r.in(1.7, 2.4), gap: [14, 28], saddle: [0.28, 0.56], tip: 8, wander: 0.05, lean: r.in(-0.2, 0.2), flare: 0.25 }) },
};

// A flat map about a middle (azimuthal, true distances from it): x east, y north there, in steps of `u` metres.
function flatMap([la0, lo0], u) {
  const s0 = Math.sin(la0 * D2R), c0 = Math.cos(la0 * D2R);
  return {
    xy(lat, lon, out = [0, 0]) {
      const a = lat * D2R, l = (lon - lo0) * D2R, s = Math.sin(a), c = Math.cos(a), cl = Math.cos(l), w = Math.acos(clamp(s0 * s + c0 * c * cl, -1, 1)), k = (w < 1e-6 ? RE : RE * w / Math.sin(w)) / u;
      out[0] = k * c * Math.sin(l); out[1] = k * (c0 * s - s0 * c * cl); return out;
    },
    geo(x, y) {
      const q = Math.hypot(x, y); if (q < 1e-6) return [la0, lo0]; const w = q * u / RE, sw = Math.sin(w), cw = Math.cos(w);
      const lon = lo0 + Math.atan2(x * sw, q * c0 * cw - y * s0 * sw) / D2R; return [Math.asin(clamp(cw * s0 + y * sw * c0 / q, -1, 1)) / D2R, lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon];
    },
  };
}

// The belts of a field, drawn once into a grid: how much each place is mountain country (belt 0..1), the lift of its valley floors (m),
// how tall its mountains count (high, m) and its stone (tone).
const CELL = 24;
function drawBelts(F) {
  const u = F.scale, M = RE * D2R / u;   // from here on the field's own metres
  const L = [...F.lines, ...(F.cones || []).map(([la, lo, amp]) => ({ p: [[la, lo]], amp, w: 0.62 * u, lift: 3, tone: F.name === 'mexico' ? 0.3 : F.name === 'italy' ? 0.55 : 0.7 })), ...(F.peaks || []).map(([la, lo, amp, tone]) => ({ p: [[la, lo]], amp, w: 0.75 * u, lift: 6, tone })), ...(F.horns || []).map(([la, lo, amp]) => ({ p: [[la, lo]], amp, w: 0.75 * u, lift: 6, tone: 0.85 }))];
  const lines = L.map(l => ({ ...l, lift: F.name === 'antarctica' ? 0 : l.lift, q: l.p.map(([a, b]) => F.map.xy(a, b)) }));
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const l of lines) { const e = (l.w + 0.5) * M + CELL; for (const [x, y] of l.q) { x0 = Math.min(x0, x - e); x1 = Math.max(x1, x + e); y0 = Math.min(y0, y - e); y1 = Math.max(y1, y + e); } }
  const W = Math.ceil((x1 - x0) / CELL) + 1, H = Math.ceil((y1 - y0) / CELL) + 1, A = new Float32Array(W * H * 4), T = new Float32Array(W * H), B = u < 1 && lines.some(l => l.kind === 'old') ? new Float32Array(W * H) : null;
  for (const l of lines) {
    const e = (l.w + 0.45 * u) * M, i = l.w - 0.45 * u, segs = l.q.length > 1 ? l.q.slice(1).map((b, k) => [l.q[k], b]) : [[l.q[0], l.q[0]]];
    for (const [a, b] of segs) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, far2 = e * e * (1 + 1e-9);
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - e - x0) / CELL)), i1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + e - x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - e - y0) / CELL)), j1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1]) + e - y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const px = x0 + ii * CELL - a[0], py = y0 + j * CELL - a[1], t = clamp((px * dx + py * dy) / L2, 0, 1), ox = px - t * dx, oy = py - t * dy; if (ox * ox + oy * oy > far2) continue; const v = 1 - smooth(Math.max(0, i) * M, e, Math.hypot(px - t * dx, py - t * dy)), k = (j * W + ii) * 4; if (v <= 0) continue;
        A[k] = Math.max(A[k], v); A[k + 1] = Math.max(A[k + 1], v * l.lift); A[k + 2] = Math.max(A[k + 2], l.kind === 'old' ? 0 : v * Math.max(48, l.amp * 1.25)); A[k + 3] += v * v * l.tone; T[j * W + ii] += v * v; if (B && l.kind === 'old') B[k / 4] = Math.max(B[k / 4], v * l.amp);
      }
    }
  }
  for (let k = 0; k < W * H; k++) if (T[k]) A[4 * k + 3] /= T[k];
  // The box of latitudes and longitudes it can reach, for a quick no.
  const box = F.at[0] < -80 ? [-90, -62, -999, 999] : [90, -90, 999, -999];
  if (F.at[0] > -80) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (A[(j * W + i) * 4] > 0) { const [la, lo] = F.map.geo(x0 + i * CELL, y0 + j * CELL); box[0] = Math.min(box[0], la - 0.3); box[1] = Math.max(box[1], la + 0.3); box[2] = Math.min(box[2], lo - 1); box[3] = Math.max(box[3], lo + 1); }
  Object.assign(F, { x0, y0, W, H, A, B, box });
}

for (const F of FIELDS) { F.scale ||= 1; F.map = flatMap(F.at, F.scale); F.sea ||= [3, 44]; drawBelts(F); }
// Low wooded hills in the small ranges: round ridges and hollows instead of rock (0..1 of their height). x, y: metres.
const back = n => Math.max(0, 1 - Math.sqrt(n * n + 0.014) * 1.75);
const roundHills = (x, y) => {
  const wx = x + 34 * noise(x / 83, y / 83, 35) + 13 * noise(x / 31, y / 31, 36), wy = y + 34 * noise(x / 83, y / 83, 37) + 13 * noise(x / 31, y / 31, 38), a = back(noise((wx * 0.8 + wy * 0.6) / 112, (wy * 0.8 - wx * 0.6) / 92, 31));
  return 0.16 + 0.54 * a + 0.3 * a * back(noise((wx * 0.5 - wy * 0.866) / 52, (wy * 0.5 + wx * 0.866) / 46, 32)) + 0.07 * noise(wx / 21, wy / 21, 33);
};
const _p = [0, 0], _b = { belt: 0, lift: 0, high: 0, tone: 0, hill: 0, lat: NaN, lon: NaN };
const inBox = (F, lat, lon) => lat > F.box[0] && lat < F.box[1] && lon > F.box[2] && lon < F.box[3];
// A range grows from one chain of chances, so the first small difference reshuffles all of it. That is why the other continents' ranges
// do not see Africa's while they grow, and Africa's put no hills of theirs into Spain or Arabia.
const AFRICAN = new Set(['maghreb', 'sahara', 'ethiopia', 'rift', 'southafrica', 'westafrica', 'madagascar']); let hideAfrica = false, onlyAfrica = false;
// How much mountain country a place is: { belt, lift, high, tone, hill (m, how far a low wooded hill stands up there) }. The answer is reused: copy what you keep.
export function rangeAt(lat, lon) {
  if (lat === _b.lat && lon === _b.lon) return _b;
  _b.lat = lat; _b.lon = lon; _b.belt = _b.lift = _b.high = _b.tone = _b.hill = 0; let sum = 0;
  if (lat < 7 && lat > -62 && lon < 90 && (lon < -27 || lon > 60)) return _b;
  for (const F of FIELDS) {
    if (!inBox(F, lat, lon) || (hideAfrica && AFRICAN.has(F.name)) || (onlyAfrica && !AFRICAN.has(F.name))) continue; F.map.xy(lat, lon, _p); const fx = (_p[0] - F.x0) / CELL, fy = (_p[1] - F.y0) / CELL, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= F.W - 1 || j >= F.H - 1) continue;
    const u = fx - i, v = fy - j, k = (j * F.W + i) * 4, A = F.A, n = F.W * 4, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v, at = o => A[k + o] * w0 + A[k + 4 + o] * w1 + A[k + n + o] * w2 + A[k + n + 4 + o] * w3, b = at(0); if (b <= 0) continue;
    _b.belt = Math.max(_b.belt, b); _b.lift = Math.max(_b.lift, at(1)); _b.high = Math.max(_b.high, at(2)); _b.tone += b * at(3); sum += b;
    if (F.B) { const B = F.B, q = k / 4, g = B[q] * w0 + B[q + 1] * w1 + B[q + F.W] * w2 + B[q + F.W + 1] * w3; if (g > 0) _b.hill = Math.max(_b.hill, g * roundHills(_p[0] * F.scale, _p[1] * F.scale)); }
  }
  if (sum) _b.tone /= sum;
  if (burns(lat, lon)) { const v = volcanoNear(lat, lon); if (v && v.V.kind < 2) { const k = 1 - smooth(0.85, 1.2, v.d / v.V.r); if (k > _b.belt) { _b.belt = k; _b.tone = 0.7; } _b.lift = Math.max(_b.lift, 3 * k); if (!v.V.kind) _b.high = Math.max(_b.high, k * Math.max(48, v.V.h * 1.2)); } }
  return _b;
}
export const rangesReady = () => FIELDS.every(F => F.relief);
export const rangeNets = () => FIELDS.map(F => [F.name, F.net?.segs.length || 0, F.net?.tris.length || 0]);
export const rangeCrests = () => FIELDS.flatMap(F => (F.net?.crests || []).map(c => ({ field: F.name, pts: c.map(([x, y, z]) => [...F.map.geo(x, y), z * F.scale]) })));

// Troughs: valleys with a flat floor and cliffs for walls, as glaciers leave them, and the basins of lakes. p: a line in the field's own metres, w: half
// the width of its floor (m) at every point; ring: a lake's shore, everything inside belongs to it.
function cutOf(p, w, ring = false) { const x = p.map(q => q[0]), y = p.map(q => q[1]); return { p, w, ring, box: [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)] }; }
function cutAt(F, x, y) {   // metres from the nearest trough's floor, negative on it
  const u = F.scale, reach = 60 / u; let best = 1e9;
  for (const { p, w, ring, box } of F.cuts) {
    if (x < box[0] - reach || x > box[1] + reach || y < box[2] - reach || y > box[3] + reach) continue; let inside = false;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy) * u - w[i] - (w[i + 1] - w[i]) * t); if (ring && (ay > y) !== (by > y) && x < dx * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    if (inside) return -9;
  }
  return best;
}

// Grow every field. floor(lat, lon): the valley floors, shore(lat, lon): metres from the sea, lakes: rings [[lat, lon]…].
export function buildRanges(env, only = null) { for (const F of FIELDS) if (!only || only.includes(F.name)) { onlyAfrica = AFRICAN.has(F.name); hideAfrica = !onlyAfrica; env.without?.(hideAfrica); _b.lat = NaN; grow(F, env); } hideAfrica = onlyAfrica = false; env.without?.(false); _b.lat = NaN; }
// The fields do not need each other to grow, so several threads can share them (land.js): what one has grown, as plain numbers, and the same put in place elsewhere.
export const RANGE_NAMES = FIELDS.map(F => F.name);
export function packRange(name) { const F = FIELDS.find(F => F.name === name); return { relief: F.relief.pack(), clears: F.clears, cuts: F.cuts, spots: Float64Array.from(F.known.keys()), floors: Float64Array.from(F.known.values()) }; }
export function takeRange(name, d, { floor }) {
  const F = FIELDS.find(F => F.name === name); F.clears = d.clears; F.cuts = d.cuts; F.net = null; let fl = null;
  F.relief = Relief.from(d.relief, (x, y) => (fl ||= floors(F, floor, new Map(Array.from(d.spots, (k, i) => [k, d.floors[i]]))))(x, y) - 3);
}
// The floors of a field, in its own metres. The generator asks for the same ones over and over: they are remembered on a 12 m grid.
function floors(F, floor, known) {
  const { geo } = F.map, u = F.scale; F.known = known;
  return (x, y) => { const k = Math.round(y / 12) * 65536 + Math.round(x / 12); let h = known.get(k); if (h === undefined) { const [a, b] = geo(Math.round(x / 12) * 12, Math.round(y / 12) * 12); known.set(k, h = floor(a, b) / u); } return h; };
}

function grow(F, { floor, shore, lakes = [], rivers = [] }) {
  F.relief = null; const { xy, geo } = F.map, u = F.scale, fl = floors(F, floor, new Map());   // everything in here is in the field's own metres, u of ours
  const sh = (x, y) => { const [a, b] = geo(x, y); return shore(a, b) / u; }, belt = (x, y) => { const [a, b] = geo(x, y); return rangeAt(a, b).belt; };
  const clears = F.clears = u < 1 ? [] : (F.clear || []).map(([la, lo, r]) => { const [x, y] = xy(la, lo); return { x, y, r }; });
  F.cuts = (F.valleys || []).map(l => cutOf(l.map(([la, lo]) => xy(la, lo)), l.map(p => p[2] / 2))); if (u < 1) for (const [la, lo, r] of F.clear || []) F.cuts.push(cutOf([xy(la, lo), xy(la, lo)], [r, r]));
  for (const ring of lakes) if (!(hideAfrica && ring.africa)) {   // a few discs along a lake's shore keep the walls out of it; in the small ranges its basin is cut out of them
    if (!ring.some(([la, lo]) => inBox(F, la, lo) && rangeAt(la, lo).belt > 0)) continue;
    const pts = ring.map(([la, lo]) => xy(la, lo)); if (u < 1) { F.cuts.push(cutOf([...pts, pts[0]], pts.map(() => 5).concat(5), true)); continue; }
    let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x / pts.length; cy += y / pts.length; }
    clears.push({ x: cx, y: cy, r: 18 }); for (const [x, y] of pts) clears.push({ x: (x + cx) / 2, y: (y + cy) / 2, r: 0.55 * Math.hypot(x - cx, y - cy) + 10 });
  }
  const net = F.net = new Net(F.seed, fl), r = rng(F.seed * 31 + 7), used = new Map();   // crest points already placed, in 60 m squares
  const use = (x, y, w) => { const k = Math.floor(y / 60) * 4096 + Math.floor(x / 60); used.has(k) ? used.get(k).push([x, y, w]) : used.set(k, [[x, y, w]]); };
  const note = (pts, w) => { for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[i + 1] || p, n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 25)); for (let k = 0; k < n; k++) use(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n, w); } };
  for (const line of rivers) if (!(hideAfrica && line.africa)) for (let i = 0; i + 1 < line.length; i++) {   // the valleys of the rivers stay open: crest lines keep a wall's width away
    const [a, b] = line[i], [c, d] = line[i + 1]; if (!inBox(F, a, b) && !inBox(F, c, d)) continue; const n = Math.max(1, Math.ceil(Math.hypot(c - a, (d - b) * Math.cos(a * D2R)) * M / u / 24));
    for (let k = 0; k < n; k++) { const [x, y] = xy(a + (c - a) * k / n, b + (d - b) * k / n); use(x, y, line[i][2] * 0.5 / u - 6); }
  }
  for (const c of F.cuts) for (let i = 0; i + 1 < c.p.length; i++) { const [a, b] = c.p[i], [e, f] = c.p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(e - a, f - b) / 24)); for (let k = 0; k < n; k++) use(a + (e - a) * k / n, b + (f - b) * k / n, c.ring ? -14 : c.w[0] / u - 30); }
  const free = (x, y, d) => {
    const i0 = Math.floor((x - d - 30) / 60), i1 = Math.floor((x + d + 30) / 60), j0 = Math.floor((y - d - 30) / 60), j1 = Math.floor((y + d + 30) / 60);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const [a, b, w] of used.get(j * 4096 + i) || []) if ((a - x) ** 2 + (b - y) ** 2 < (d + w) ** 2) return false;
    for (const c of clears) if (Math.hypot(c.x - x, c.y - y) < c.r + d * 0.55) return false; return true;
  };
  const ok = (x, y, d, edge = 44) => belt(x, y) > 0.45 && sh(x, y) > edge && free(x, y, d);

  const mount = (x, y, h, n, g) => {   // a great mountain: sharp edges down to the ground on every side, and smaller crystals leaning on it
    const f = fl(x, y), a0 = r() * 6.283, feet = [];
    if (h > 80) {   // the greatest: long jagged ridges run down from the summit, with lower tops of their own
      for (let k = 0; k < n; k++) {
        let a = a0 + (k + r.in(-0.22, 0.22)) * 6.283 / n, px = x, py = y, at = 0; const pts = [{ x, y, z: f + h }], long = h * r.in(0.78, 1.08) / g * 1.35 * (F.reach ?? 1);
        for (const [t, z] of [[0.26, 0.74], [0.5, 0.55], [0.74, 0.36], [1, 0.17]]) { const l = long * (t - at); at = t; a += r.in(-0.5, 0.5); px += Math.cos(a) * l; py += Math.sin(a) * l; const q = fl(px, py); pts.push({ x: px, y: py, z: q + h * z * r.in(0.88, 1.12) }); }
        net.chain(pts, { face: g * r.in(0.98, 1.2), gap: [20, 40], saddle: [0.78, 0.93], tip: 4, wander: 0.07, lean: r.in(-0.22, 0.22) }); note(pts.slice(1), 0);
        const b = a0 + (k + r.in(-0.1, 0.1)) * 6.283 / n, l = h * 0.42 / g; feet.push([x + Math.cos(b) * l, y + Math.sin(b) * l, f + h * 0.5]);
      }
      net.peak([x, y, f + h], feet, { fold: 0.06, horn: 0.1 }); return;
    }
    for (let k = 0; k < n; k++) { const a = a0 + (k + r.in(-0.24, 0.24)) * 6.283 / n, l = h / (g * r.in(0.62, 0.98)), px = x + Math.cos(a) * l, py = y + Math.sin(a) * l; feet.push([px, py, Math.min(f, fl(px, py)) - 2]); }
    net.peak([x, y, f + h], feet, { fold: 0.08 });
    for (let i = 0; i < n * 1.6; i++) { const b = a0 + (i + r()) * 6.283 / n, d = r.in(0.25, 0.7) * h / (g * 0.85); net.rib([x + Math.cos(b) * d, y + Math.sin(b) * d, f + Math.min(h * 0.8, h - g * 0.85 * d + r.in(1, 3 + h * 0.08))], Math.cos(b), Math.sin(b), g * r.in(0.85, 1.1), false, g * 1.15); }
  };
  const wide = u < 1 ? 1.5 : 1;
  for (const [la, lo, m] of F.cones || []) {   // volcanoes: broad at the foot, steep at the top (Europe's broader still)
    const h = m / u, [x, y] = xy(la, lo), f = fl(x, y), n = 7 + Math.floor(r() * 2), a0 = r() * 6.283, feet = [];
    for (let k = 0; k < n; k++) { const a = a0 + (k + r.in(-0.2, 0.2)) * 6.283 / n, l = h * wide * r.in(1.02, 1.26), px = x + Math.cos(a) * l, py = y + Math.sin(a) * l; feet.push([px, py, Math.min(f, fl(px, py)) - 2]); }
    net.peak([x, y, f + h], feet, { fold: 0.05, horn: u < 1 ? 0.2 : 0.34 }); use(x, y, h * 0.55 * wide);
    for (let i = 0; i < 4; i++) { const b = a0 + (i + r()) * 1.57, d = h * wide * r.in(0.45, 0.8); net.rib([x + Math.cos(b) * d, y + Math.sin(b) * d, f + h - d * 1.02 / wide + r.in(1, 5)], Math.cos(b), Math.sin(b), 0.95 / wide, false, 1.1 / wide); }
  }
  for (const [la, lo, m, turn] of F.horns || []) {   // the tip leans over its feet a little, like the Matterhorn's
    const h = m / u, [x, y] = xy(la, lo), f = fl(x, y), feet = []; for (let k = 0; k < 4; k++) { const a = turn + (k + r.in(-0.06, 0.06)) * 1.5708, l = h / r.in(1.45, 1.8), px = x + Math.cos(a) * l, py = y + Math.sin(a) * l; feet.push([px, py, fl(px, py) - 2]); }
    net.peak([x + 0.09 * h, y - 0.03 * h, f + h], feet, { fold: 0.05, horn: 0.46 }); use(x, y, h * 0.42);
  }
  for (const [la, lo, m] of F.peaks || []) { const h = m / u, [x, y] = xy(la, lo); mount(x, y, h, h > 80 ? 4 : 5, h > 80 ? 1.35 : 1.15); use(x, y, h * 0.35); }

  const run = (pts, S) => { if (pts.length > 1) net.chain(pts, STYLE[S.kind || 'alps'].make(r)); else if (pts.length) net.pyramid(pts[0].x, pts[0].y, pts[0].z, { g: S.kind === 'old' ? 0.7 : S.kind === 'fangs' ? r.in(2, 2.8) : r.in(1.4, 2.0), crystals: S.kind === 'old' ? 0 : 1 }); note(pts, 0); };
  const mains = [];
  for (const S of F.lines) {   // the main chains: runs of summits with a pass after each
    if (S.kind === 'old' && u < 1) continue;   // round hills instead (rangeAt)
    const kind = S.kind || 'alps', step = STYLE[kind].step, room = S.room ? S.room / u : kind === 'fangs' ? 48 : kind === 'old' ? 62 : 70, bend = (kind === 'alps' ? 1 : 0.5) * (F.bend ?? 1), edge = S.shore ? S.shore / u : 44, amp = S.amp / u;
    const line = S.p.map(([la, lo]) => xy(la, lo)), acc = [0]; let L = 0; for (let i = 1; i < line.length; i++) acc.push(L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const at = s => { let i = 1; while (i < line.length - 1 && acc[i] < s) i++; const t = (s - acc[i - 1]) / (acc[i] - acc[i - 1]), a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), o = bend * Math.min(1, S.w / 1.3 / u) * (54 * noise(s / 260, S.amp + acc.length, 3) + 24 * noise(s / 90, S.amp, 5)); return [a[0] + dx * t - dy / l * o, a[1] + dy * t + dx / l * o, dx / l, dy / l]; };
    let pts = [], left = 3 + Math.floor(r() * 3), king = Math.floor(r() * left);
    for (let s = r.in(0, 20); s < L; s += r.in(...step)) {
      const [x, y, tx, ty] = at(s), good = ok(x, y, room, edge);
      if (good) { const z = fl(x, y) + amp * (kind === 'old' ? r.in(0.72, 1.08) : pts.length === king ? r.in(1.12, 1.4) : r.in(0.62, 1.02)); pts.push({ x, y, z, tx, ty }); }
      if (pts.length && (pts.length >= left || !good)) { run(pts, S); if (kind === 'alps') mains.push(pts); s += kind === 'old' ? r.in(0, 30) : r.in(26, 64); pts = []; left = 3 + Math.floor(r() * 4); king = Math.floor(r() * left); }
    }
    if (pts.length) { run(pts, S); if (kind === 'alps') mains.push(pts); }
  }
  const alps = { kind: 'alps' };
  for (const pts of mains) for (const side of [1, -1]) for (let i = r() < 0.5 ? 0 : 1; i < pts.length; i += 1 + Math.floor(r() * 2)) {   // side ranges
    const p = pts[i], out = [{ x: p.x, y: p.y, z: p.z }]; let ang = Math.atan2(p.tx * side, -p.ty * side) + r.in(-0.6, 0.6), z = p.z, { x, y } = p;
    for (let k = 0; k < 4; k++) { const l = r.in(52, 78); ang += r.in(-0.3, 0.3); x += Math.cos(ang) * l; y += Math.sin(ang) * l; const f = fl(x, y); z = f + (z - f) * r.in(0.66, 0.96); if (z - f < 22 || !ok(x, y, k ? 80 : 52, 30)) break; out.push({ x, y, z }); }
    if (out.length > 1) { net.chain(out, STYLE.alps.make(r)); note(out.slice(1), 0); }
  }
  const [bx, by] = [F.W * CELL, F.H * CELL], dry = F.lines.filter(l => l.kind), wild = (x, y) => canyonAt(...geo(x, y), 0, null).k < 0.15 && !(F.B && rangeAt(...geo(x, y)).hill > 0) && !dry.some(l => l.p.some(([la, lo]) => { const [a, b] = xy(la, lo); return Math.hypot(a - x, b - y) < 90; }));
  for (let i = 0; i < F.fill * GROWN ** 2 * 5; i++) {   // free-standing ridges fill the widest valleys
    let x = F.x0 + r() * bx, y = F.y0 + r() * by, a = r.in(0, 6.283); if (belt(x, y) < 0.75 || !ok(x, y, 112) || !wild(x, y)) continue;
    const pts = [], top = r.in(...F.tops) / u * 1.35, n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n && ok(x, y, 92); k++) { pts.push({ x, y, z: fl(x, y) + top * r.in(0.62, 1) }); const l = r.in(50, 74); a += r.in(-0.5, 0.5); x += Math.cos(a) * l; y += Math.sin(a) * l; }
    run(pts, alps);
  }
  for (let i = 0; i < F.fill * GROWN ** 2 * 6; i++) {   // lone peaks and small pyramids on what is left
    const x = F.x0 + r() * bx, y = F.y0 + r() * by, big = i < F.fill * GROWN ** 2 * 2; if (belt(x, y) < 0.75 || !ok(x, y, big ? 82 : 58) || !wild(x, y)) continue;
    if (big && r() < 0.8) {   // most are short crests rather than single points
      const a = r() * 6.283, l = r.in(30, 46), top = r.in(...F.tops) / u, n = 2 + Math.floor(r() * 1.6), pts = []; for (let k = 0; k < n; k++) { const s = (k - (n - 1) / 2) * l, qx = x + Math.cos(a) * s + r.in(-7, 7), qy = y + Math.sin(a) * s + r.in(-7, 7); pts.push({ x: qx, y: qy, z: fl(qx, qy) + top * r.in(0.55, 1) }); }
      net.chain(pts, STYLE.alps.make(r)); note(pts, 0); continue;
    }
    net.pyramid(x, y, fl(x, y) + (big ? r.in(...F.tops) / u : r.in(8, 20)), { n: 4 + Math.floor(r() * 2), g: big ? r.in(1.4, 2) : r.in(1.1, 1.5), crystals: 1 }); use(x, y, big ? 0 : -14);
  }
  // Places built by hand bring their own mountains (places.js): here they sink away, after everything has been placed, so the rest of the range stays as it is.
  for (const [la, lo, r] of placeClears()) { if (!inBox(F, la, lo)) continue; const [x, y] = xy(la, lo); if (u < 1) F.cuts.push(cutOf([[x, y], [x, y]], [r, r])); else F.clears.push({ x, y, r }); }
  F.relief = new Relief(net.segs, (x, y) => fl(x, y) - 3, 20, net.tris);
}

// Height of the rock at a place (m above R), or -99 where there is none. Near the sea, lakes and cities it sinks away.
export function rangeRock(lat, lon, floor, shore) {
  if (lat < 7 && lat > -62 && lon < 90 && (lon < -27 || lon > 60)) return -99; let best = -99;
  if (burns(lat, lon)) { const v = volcanoNear(lat, lon); if (v && v.V.kind < 2) { const h = cone(v); if (h > 0) best = floor - 1.5 + (v.V.kind ? Math.min(h, 0.84 * Math.max(0, shore - 1)) : h * smooth(0.5, 11, shore)) * 1.02; } }   // on a small island the green ones start at the beach, not on a wall
  for (const F of FIELDS) {
    if (!F.relief || !inBox(F, lat, lon)) continue; const [x, y] = F.map.xy(lat, lon, _p); const u = F.scale; let h = F.relief.at(x, y); if (h > -99) h *= u; if (h <= floor) continue;
    const up = h - floor; h += shards(x * u, y * u, 13.5 * (0.4 + 0.6 * u)) * Math.min(1, up / 44) * (3.2 + 1.8 * noise(x / 70, y / 70, 21)) * (0.3 + 0.7 * u) * (rangeAt(lat, lon).high < 1 ? 0.3 : 1);
    if (u < 1) {   // hills lie a little lower, so no thin edges show over the ground; troughs are cut out, their walls broken like the rock; ranges end in foothills
      h -= 1.5; if (F.cuts?.length) { const d = cutAt(F, x, y); if (d < 60) { const X = x * u, Y = y * u; h = Math.min(h, d < -6 ? -99 : floor + 3 + 2.3 * (d + 8 * shards(X, Y, 25, 47) + 3.5 * shards(X, Y, 11, 53) + 4 * noise(X / 37, Y / 37, 23))); } }
      if (h <= floor) continue; h = floor + (h - floor) * smooth(0.04, 0.55, rangeAt(lat, lon).belt); F.map.xy(lat, lon, _p);
    }
    let k = smooth(F.sea[0], F.sea[1], shore);
    for (const c of F.clears) { const dx = c.x - x, dy = c.y - y, q = dx * dx + dy * dy; if (q < (c.r + 40) ** 2) k = Math.min(k, smooth(c.r, c.r + 40, Math.sqrt(q))); }
    best = Math.max(best, k >= 1 ? h : floor + (h - floor) * k);
  }
  return best;
}
// The valley floors are never quite flat: soft lumps and hollows (m over the plain floor).
export const rangeLumps = (x, y, z) => 1.3 * noise((x + z * 0.37) * RE / 27, (y - z * 0.21) * RE / 27, 12) + 0.55 * noise((x - z * 0.29) * RE / 12, (y + z * 0.43) * RE / 12, 13);
