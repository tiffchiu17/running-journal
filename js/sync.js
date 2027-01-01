// Shares the journal between devices. Each item carries the time it last changed; the newest copy wins.
import * as db from './db.js';

// local and remote: { 'runs/r1': time }, negative when deleted at that time.
export function plan(local, remote) {
  const out = { pull: [], push: [], drop: [], bury: [] };
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[k] || 0, r = remote[k] || 0;
    if (Math.abs(r) > Math.abs(l)) out[r > 0 ? 'pull' : 'drop'].push(k);
    else if (Math.abs(l) > Math.abs(r)) { if (l > 0) out.push.push(k); else if (r) out.bury.push(k); }
  }
  return out;
}

export const sync = { on: false, busy: false, at: 0, error: '' };
let key = '';
const tell = () => dispatchEvent(new Event('sync'));
async function call(body, pass = key) {
  let r; try { r = await fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json', 'x-journal-key': encodeURIComponent(pass) }, body: JSON.stringify(body) }); } catch { throw new Error('offline'); }
  if (r.ok) return r.json();
  const e = new Error(r.status === 404 || r.status === 405 ? 'old' : 'server'); try { e.message = (await r.json()).error || e.message; } catch { /* not our server code */ } throw e;
}
async function each(list, fn) { const q = [...list]; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await fn(q.shift()); })); }

export async function loadSync() { const s = await db.get('kv', 'sync'); key = s?.key || ''; sync.on = !!key; sync.at = s?.at || 0; }
export async function turnOn(pass) { await call({ op: 'index' }, pass); key = pass; sync.on = true; sync.error = ''; await db.put('kv', { id: 'sync', key, at: 0 }); }
// Walks through the set-up. Each step is true, false or null (not reached).
export async function check(pass = key) {
  const out = { steps: [null, null, null, null, null], error: '', count: null };
  try { const { items } = await call({ op: 'check' }, pass); out.steps.fill(true); const live = Object.entries(items).filter(([, u]) => u > 0).map(([k]) => k.split('/')[0]); out.count = { runs: live.filter((s) => s === 'runs').length, photos: live.filter((s) => s === 'photos').length }; }
  catch (e) { out.error = e.message; const at = { old: 0, setup: 1, password: 2, nostore: 3, nokey: 3, storage: 4 }[e.message]; if (at != null) { out.steps.fill(true, 0, at); out.steps[at] = false; } }
  return out;
}
export async function turnOff() { key = ''; sync.on = false; sync.at = 0; await db.del('kv', 'sync'); tell(); }

// Returns the keys that changed on this device.
export async function syncNow() {
  if (!key || sync.busy) return [];
  sync.busy = true; sync.error = ''; tell(); const changed = new Set();
  try {
    for (let go = 0; ; go++) {
      const local = await db.changes(), { items, etag } = await call({ op: 'index' }), p = plan(local, items);
      await each(p.pull, async (k) => { const [s, id] = k.split('/'); let data; try { ({ data } = await call({ op: 'get', k })); } catch (e) { if (e.message === 'missing') return; throw e; } if (await db.take(s, id, data, items[k])) changed.add(k); });
      for (const k of p.drop) { await db.drop(...k.split('/'), -items[k]); changed.add(k); }
      const next = { ...items };
      await each(p.push, async (k) => { const v = await db.pack(...k.split('/')); if (v) { await call({ op: 'put', k, data: v }); next[k] = v.u || 1; } });
      for (const k of p.bury) next[k] = local[k];
      if (p.push.length || p.bury.length) {
        try { await call({ op: 'commit', items: next, etag }); } catch (e) { if (e.message === 'changed' && go < 3) continue; throw e; }
        for (const k of p.bury) await call({ op: 'del', k }).catch(() => {});
      }
      break;
    }
    sync.at = Date.now(); if (key) await db.put('kv', { id: 'sync', key, at: sync.at });
  } catch (e) { sync.error = e.message; } finally { sync.busy = false; tell(); }
  return [...changed];
}
