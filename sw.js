// The game's store on the device (PWA), so that it plays without a network. Ignored where service workers are not allowed.
// One store is one version: old and new code never mix. `npm run offline` stamps the name from the contents of all files, and a new name is how an installed game notices a new version.
const CACHE = 'paper-rocket-079dfc77';
const ours = name => name.startsWith('paper-rocket-');
async function keep(c, url) { if (await c.match(url, { ignoreVary: true })) return; const r = await fetch(url, { cache: 'no-cache' }); if (r.ok) await c.put(url, r); }

// A new version first fetches everything the old one had stored, while the old one plays on. It takes over at the next start ('now', sent by index.html), never in the middle of a game.
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  for (const name of await caches.keys()) if (ours(name) && name !== CACHE) for (const r of await (await caches.open(name)).keys()) if (new URL(r.url).origin === self.location.origin) await keep(c, r.url);   // old stores hold letters from Google: the game has its own now
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(names => Promise.all(names.filter(n => ours(n) && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const page = e.request.mode === 'navigate', at = new URL(e.request.url), key = page ? at.origin + at.pathname : e.request.url;   // the game's page is the same with any ?settings
  e.respondWith(caches.open(CACHE).then(async c => await c.match(key, { ignoreVary: true }) || fetch(e.request, page ? {} : { cache: 'no-cache' }).then(r => { if (r.status === 200) e.waitUntil(c.put(key, r.clone())); return r; })));
});

// The installed app asks for the rest ('fill'): everything it has not used yet, one file after the other (files.json, made by tools/offline.mjs).
let filling = null;
self.addEventListener('message', e => {
  if (e.data === 'now') self.skipWaiting();
  if (e.data === 'fill') e.waitUntil(filling ||= fill().finally(() => { filling = null; }));
});
async function fill() {
  const c = await caches.open(CACHE), list = await (await fetch('files.json', { cache: 'no-store' })).json();
  for (const f of list) { if (self.registration.installing || self.registration.waiting) return; await keep(c, new URL(f, self.location).href); }   // not when a newer version is on its way: its files don't belong in here
}
