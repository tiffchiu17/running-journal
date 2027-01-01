// Everything lives in this browser's IndexedDB. Stores: runs, photos, gear, tracks, links, kv.
const STORES = ['runs', 'photos', 'gear', 'tracks', 'links', 'kv'];
let opening;
const open = () => opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('running-journal', 1);
  r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => { r.result.onclose = () => { opening = null; }; ok(r.result); };
  r.onerror = () => { opening = null; no(r.error); };
});
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || q?.error);
  });
}
export const all = (s) => tx(s, 'readonly', (o) => o.getAll());
export const get = (s, id) => tx(s, 'readonly', (o) => o.get(id));
export const put = (s, v) => tx(s, 'readwrite', (o) => o.put(v));
export const del = (s, id) => tx(s, 'readwrite', (o) => o.delete(id));
export const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const toUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
// Songs are left out: they can be large, and the original files are still on the phone.
export async function exportAll() {
  const out = { app: 'running-journal', v: 1, at: new Date().toISOString() };
  for (const s of ['runs', 'gear', 'links']) out[s] = await all(s);
  out.photos = []; for (const p of await all('photos')) out.photos.push({ ...p, blob: await toUrl(p.blob) });
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
const ID = /^[a-z0-9]{2,40}$/i, num = (v) => Number.isFinite(v) ? v : 0, str = (v, n = 4000) => typeof v === 'string' ? v.slice(0, n) : '';
const list = (v, n = 50) => Array.isArray(v) ? v.slice(0, n).map((x) => str(x, 60)).filter(Boolean) : [];
// A backup is a file from outside: keep only known fields, in known shapes.
export async function importAll(text) {
  const d = JSON.parse(text); if (d?.app !== 'running-journal') throw new Error('not a backup');
  const ok = (a) => (Array.isArray(a) ? a : []).filter((x) => x && ID.test(x.id));
  let n = 0;
  for (const r of ok(d.runs)) {
    const points = (Array.isArray(r.points) ? r.points : []).filter((p) => Array.isArray(p) && p.length === 6 && p.every(Number.isFinite));
    await put('runs', { id: r.id, startedAt: num(r.startedAt), secs: num(r.secs), dist: num(r.dist), top: num(r.top), gapS: num(r.gapS), points, place: str(r.place, 60), friends: list(r.friends), feel: num(r.feel), hurt: num(r.hurt), where: list(r.where), gear: list(r.gear), loved: !!r.loved, saved: !!r.saved, past: !!r.past, taps: (Array.isArray(r.taps) ? r.taps : []).filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)),
      notes: (Array.isArray(r.notes) ? r.notes : []).slice(0, 12).map((x) => ({ q: str(x?.q, 200), a: str(x?.a) })) }); n++;
  }
  for (const g of ok(d.gear)) await put('gear', { id: g.id, name: str(g.name, 60), t: num(g.t) });
  for (const l of ok(d.links)) if (/^https:\/\//.test(l.url)) await put('links', { id: l.id, name: str(l.name, 80), url: str(l.url, 600), t: num(l.t) });
  for (const p of ok(d.photos)) if (/^data:image\/jpeg;base64,/.test(p.blob)) await put('photos', { id: p.id, runId: ID.test(p.runId) ? p.runId : null, gearId: ID.test(p.gearId) ? p.gearId : null, t: num(p.t), blob: await (await fetch(p.blob)).blob() });
  return n;
}
