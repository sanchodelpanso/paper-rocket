// Paint for the machines, earned with Ace stamps and chosen in the passport's paint shop (saved as progress 'paint').
// after: opened by a mission instead (what: its name).
// hex replaces the red of the racer, the jet and the rockets; trim replaces their cream.
export const PAINTS = [
  { id: 'red', name: 'Racing red', aces: 0, hex: '#d9402f', trim: '#f3ead6' },
  { id: 'boca', name: 'Blue and gold', aces: 0, after: 'boca', what: 'Match Day', hex: '#1f57b4', trim: '#ffc21a' },
  { id: 'sky', name: 'Sky blue', aces: 1, hex: '#3b8fd0', trim: '#f8f3e4' },
  { id: 'forest', name: 'Forest green', aces: 3, hex: '#2f7d4a', trim: '#f2e8ca' },
  { id: 'orange', name: 'Orange', aces: 5, hex: '#ee7a1e', trim: '#fbf2df' },
  { id: 'violet', name: 'Violet', aces: 8, hex: '#7a50b5', trim: '#f2ebf6' },
  { id: 'gold', name: 'Black and gold', aces: 12, hex: '#2c2a31', trim: '#e3b03a' },
  { id: 'silver', name: 'Silver', aces: 20, hex: '#aab4be', trim: '#edf1f3' },
];
export const paintOpen = (p, aces, progress) => (p.after ? progress.done(p.after) : aces >= p.aces);
export const paintOf = id => PAINTS.find(p => p.id === id) || PAINTS[0];
