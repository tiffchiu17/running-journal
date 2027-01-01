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
// Shared stores remember when each item changed, and when it was deleted, so devices can sync.
const SHARED = ['runs', 'photos', 'gear', 'links'], shared = (s) => SHARED.includes(s), dead = (s, id) => `dead:${s}/${id}`;
const saved = () => globalThis.dispatchEvent?.(new Event('saved'));
const raw = (s, v) => tx(s, 'readwrite', (o) => o.put(v)), gone = (s, id) => tx(s, 'readwrite', (o) => o.delete(id));
export async function put(s, v) { if (!shared(s)) return raw(s, v); v.u = Math.max(Date.now(), (v.u || 0) + 1); await raw(s, v); saved(); }
export async function del(s, id) { const old = shared(s) && await get(s, id); await gone(s, id); if (shared(s)) { await raw('kv', { id: dead(s, id), u: Math.max(Date.now(), (old?.u || 0) + 1) }); saved(); } }
export const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const toUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const wrap = async (s, v) => v && (s === 'photos' ? { ...v, blob: await toUrl(v.blob) } : v);
// Songs are left out: they can be large, and the original files are still on the phone.
export async function exportAll() {
  const out = { app: 'running-journal', v: 1, at: new Date().toISOString() };
  for (const s of SHARED) { out[s] = []; for (const v of await all(s)) out[s].push(await wrap(s, v)); }
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
const ID = /^[a-z0-9]{2,40}$/i, num = (v) => Number.isFinite(v) ? v : 0, str = (v, n = 4000) => typeof v === 'string' ? v.slice(0, n) : '', arr = (v) => Array.isArray(v) ? v : [];
const list = (v, n = 50) => arr(v).slice(0, n).map((x) => str(x, 60)).filter(Boolean), nums = (v, n) => arr(v).filter((p) => Array.isArray(p) && p.length === n && p.every(Number.isFinite));
// Backups and synced items come from outside: keep only known fields, in known shapes. Null if unusable.
const clean = {
  runs: (r) => ({ id: r.id, startedAt: num(r.startedAt), secs: num(r.secs), dist: num(r.dist), top: num(r.top), gapS: num(r.gapS), points: nums(r.points, 6), place: str(r.place, 60), friends: list(r.friends), feel: num(r.feel), hurt: Math.min(4, Math.max(0, Math.round(num(r.hurt)))), where: list(r.where), gear: list(r.gear), loved: !!r.loved, saved: !!r.saved, past: !!r.past, page: !!r.page, title: str(r.title, 80), taps: nums(r.taps, 2), notes: arr(r.notes).slice(0, 12).map((x) => ({ q: str(x?.q, 200), a: str(x?.a) })) }),
  gear: (g) => ({ id: g.id, name: str(g.name, 60), t: num(g.t) }),
  links: (l) => /^https:\/\//.test(l.url) ? { id: l.id, name: str(l.name, 80), url: str(l.url, 600), t: num(l.t) } : null,
  photos: async (p) => /^data:image\/jpeg;base64,/.test(p.blob) ? { id: p.id, runId: ID.test(p.runId) ? p.runId : null, gearId: ID.test(p.gearId) ? p.gearId : null, t: num(p.t), blob: await (await fetch(p.blob)).blob() } : null,
};
export async function importAll(text) {
  const d = JSON.parse(text); if (d?.app !== 'running-journal') throw new Error('not a backup');
  let n = 0; for (const s of SHARED) for (const x of arr(d[s])) { const v = x && ID.test(x.id) && await clean[s](x); if (v) { await put(s, v); if (s === 'runs') n++; } }
  return n;
}

/* For sync.js */
export async function changes() {
  const out = {}; for (const v of await all('kv')) if (v.id.startsWith('dead:')) out[v.id.slice(5)] = -v.u;
  for (const s of SHARED) for (const v of await all(s)) { const k = `${s}/${v.id}`, u = v.u || 1; if (u > -(out[k] || 0)) out[k] = u; }
  return out;
}
export const pack = async (s, id) => wrap(s, await get(s, id));
export async function take(s, id, data, u) { // never over something newer saved here meanwhile
  const v = shared(s) && data?.id === id && ID.test(id) && await clean[s](data), now = await get(s, id);
  if (!v || (now?.u || 0) > u) return false; await raw(s, { ...v, u }); return true;
}
export async function drop(s, id, u) { await gone(s, id); await raw('kv', { id: dead(s, id), u }); }
