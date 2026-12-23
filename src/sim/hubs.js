// The big South American cities the highway network runs between (positions after the Gemini road atlas,
// south_america_roads_cities_plan.md; the towns themselves are made by our planner). [name, lat, lon, size]
// size: 2 a big city, 1 a town. Cities already placed elsewhere in decor.js (Rio, São Paulo, Santiago, Lima, the
// home city, Mar del Plata, Ushuaia) are not repeated here.
export const HUBS_SA = [
  ['Caracas', 10.5, -66.9, 2], ['Cartagena', 10.4, -75.5, 1], ['Bogotá', 4.6, -74.1, 2], ['Guayaquil', -2.2, -79.9, 1],
  ['Manaus', -3.1, -60.0, 1], ['Belém', -1.45, -48.5, 1], ['Fortaleza', -3.7, -38.5, 1], ['Recife', -8.05, -34.9, 1],
  ['Salvador', -12.97, -38.5, 2], ['Brasília', -15.8, -47.9, 2], ['Cuiabá', -15.6, -56.1, 1],
  ['Santa Cruz', -17.8, -63.2, 1], ['Asunción', -25.3, -57.6, 1], ['Tucumán', -27.6, -64.0, 1],
  ['Antofagasta', -23.65, -70.4, 1], ['Córdoba', -31.4, -64.2, 2], ['Rosario', -32.95, -60.65, 1],
  ['Montevideo', -34.9, -56.2, 2], ['Porto Alegre', -30.0, -51.2, 1], ['Bahía Blanca', -38.7, -62.3, 1],
  ['Bariloche', -41.1, -71.3, 1], ['Puerto Madryn', -42.8, -65.0, 1], ['Comodoro Rivadavia', -45.9, -67.5, 1],
  ['Río Gallegos', -51.6, -69.2, 1],
  ['Rio de Janeiro', -22.9, -43.2, 0], ['São Paulo', -23.5, -46.6, 0], ['Santiago', -33.4, -70.6, 0], ['Lima', -12.0, -77.0, 0],
];
