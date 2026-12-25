// The pilot's book: a licence with Tomi's photo, and a page of stamps from everywhere he has landed. Drawn by ui/book.js.
//   seals   what he may fly · after: the mission that brings it
//   es, tierra   the Spanish words for name and land, where they differ
//   places  one stamp each, in the order of the journey · shape, ink and picture are the stamp's own · by: who gives it · SPACE: the ones that come from nowhere on Earth
export const SEALS = [
  { id: 'prop', name: 'Propeller planes', es: 'Hélice', pic: 'prop', ink: '#b5342a', after: 'm1' },
  { id: 'jet', name: 'Jets', es: 'Jets', pic: 'jet', ink: '#2c5f9e', after: 'sf' },
  { id: 'rocket', name: 'Rockets', es: 'Cohetes', pic: 'rocket', ink: '#5b4a94', after: 'm4' },
];
export const PLACES = [
  { id: 'ice', name: 'Base Esperanza', land: 'Antártida', shape: 'round', pic: 'berg', ink: '#2f6fae', by: 'alma' },
  { id: 'boca', name: 'La Boca', land: 'Buenos Aires', shape: 'shield', pic: 'drum', ink: '#1f4f9c', by: 'nico' },
  { id: 'sf', name: 'San Francisco', land: 'California', shape: 'oval', pic: 'bridge', ink: '#b5442c', by: 'june' },
  { id: 'ny', name: 'New York', es: 'Nueva York', land: 'United States', tierra: 'Estados Unidos', shape: 'box', pic: 'liberty', ink: '#2f7d6b', by: 'june' },
  { id: 'lon', name: 'London', es: 'Londres', land: 'England', tierra: 'Inglaterra', shape: 'hex', pic: 'clock', ink: '#34508c', by: 'arthur' },
  { id: 'bcn', name: 'Hello, Mum!', es: '¡Hola, mamá!', land: 'London', tierra: 'Londres', shape: 'round', pic: 'heart', ink: '#c0392b', by: 'emi' },
  { id: 'tos', name: 'Tromsø', land: 'Norge', tierra: 'Noruega', shape: 'tri', pic: 'aurora', ink: '#1f7f74', by: 'ingrid' },
  { id: 'kili', name: 'Kilimanjaro', land: 'Tanzania', shape: 'oval', pic: 'kili', ink: '#8a5a24', by: 'juma' },
  { id: 'syd', name: 'Sydney', es: 'Sídney', land: 'Australia', shape: 'shield', pic: 'opera', ink: '#1f6f9c', by: 'beto' },
  { id: 'ei', name: 'Rapa Nui', land: 'Easter Island', tierra: 'Isla de Pascua', shape: 'box', pic: 'moai', ink: '#6b4a3a', by: 'beto' },
];
export const SPACE = [
  { id: 'orbit', name: 'The Lantern', es: 'El Farol', land: 'Round the Earth', tierra: 'En órbita', shape: 'round', pic: 'lantern', ink: '#2f6fae', by: 'maya' },
  { id: 'kettle', name: 'The Kettle', es: 'La Pava', land: 'Teatime in orbit', tierra: 'Té en órbita', shape: 'oval', pic: 'kettle', ink: '#6d7a2c', by: 'arthur' },
  { id: 'far', name: 'Far side', es: 'Lado oculto', land: 'Behind the Moon', tierra: 'Detrás de la Luna', shape: 'box', pic: 'craters', ink: '#b5442c', by: 'june' },
  { id: 'moon', name: 'The Moon', es: 'La Luna', land: 'Luna', tierra: 'Sin aire', shape: 'shield', pic: 'flag', ink: '#5b4a94', by: 'emi' },
  { id: 'pebble', name: 'Pebble', es: 'Piedrita', land: 'Older than the Earth', tierra: 'Más vieja que la Tierra', shape: 'hex', pic: 'stone', ink: '#b06a1c', by: 'alma' },
];
export const stampOf = id => PLACES.find(p => p.id === id) || SPACE.find(p => p.id === id) || SEALS.find(p => p.id === id);
