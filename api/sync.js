// Keeps one private copy of the journal in Vercel Blob so your devices can share it.
// Needs a private Blob store connected to the project, and a JOURNAL_PASSWORD environment variable.
import { createHash, timingSafeEqual } from 'node:crypto';
import { get, put, del, BlobPreconditionFailedError } from '@vercel/blob';

const KEY = /^(runs|photos|gear|links)\/[a-z0-9]{2,40}$/i, INDEX = 'journal/index.json';
const file = (k) => `journal/${k}.json`, hash = (s) => createHash('sha256').update(s).digest();
const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Vercel can hand over storage access as a read-write token, or as a store id plus a short-lived key sent
// with each request. Either may carry a custom name, chosen when the store was connected.
function access(request) {
  const env = process.env, find = (name, value) => Object.entries(env).find(([k, v]) => name.test(k) && value.test(v || ''))?.[1];
  const token = env.BLOB_READ_WRITE_TOKEN || find(/READ_WRITE_TOKEN$/, /^vercel_blob_rw_/); if (token) return { token };
  const storeId = env.BLOB_STORE_ID || find(/STORE_ID$/, /^store_/), oidcToken = request.headers.get('x-vercel-oidc-token') || env.VERCEL_OIDC_TOKEN;
  return storeId && oidcToken ? { storeId, oidcToken } : { missing: storeId ? 'nokey' : 'nostore' };
}
const save = (auth, path, text, more) => put(path, text, { ...auth, access: 'private', contentType: 'application/json', addRandomSuffix: false, ...more });
async function read(auth, path) {
  const r = await get(path, { ...auth, access: 'private', useCache: false });
  return r?.stream ? { text: await new Response(r.stream).text(), etag: r.blob.etag } : null;
}

export async function POST(request) {
  const want = process.env.JOURNAL_PASSWORD || '';
  if (want.length < 10) return reply(503, { error: 'setup' });
  let given = ''; try { given = decodeURIComponent(request.headers.get('x-journal-key') || ''); } catch { /* not a valid header */ }
  if (!timingSafeEqual(hash(given), hash(want))) { await new Promise((ok) => setTimeout(ok, 800)); return reply(401, { error: 'password' }); }
  let b; try { b = await request.json(); } catch { return reply(400, { error: 'request' }); }
  if (['get', 'put', 'del'].includes(b.op) && !KEY.test(b.k)) return reply(400, { error: 'request' });
  const auth = access(request); if (auth.missing) return reply(503, { error: auth.missing });
  try {
    if (b.op === 'index') { const r = await read(auth, INDEX); return reply(200, { items: r ? JSON.parse(r.text) : {}, etag: r?.etag || '' }); }
    if (b.op === 'check') { // really saves, reads back and removes a small file
      const path = 'journal/check.json', mark = String(Date.now()); await save(auth, path, mark, { allowOverwrite: true });
      const back = await read(auth, path); await del(path, auth); if (back?.text !== mark) throw new Error('The test file did not read back the same.');
      const r = await read(auth, INDEX); return reply(200, { items: r ? JSON.parse(r.text) : {} });
    }
    if (b.op === 'get') { const r = await read(auth, file(b.k)); return r ? reply(200, { data: JSON.parse(r.text) }) : reply(404, { error: 'missing' }); }
    if (b.op === 'put') { await save(auth, file(b.k), JSON.stringify(b.data), { allowOverwrite: true }); return reply(200, {}); }
    if (b.op === 'del') { await del(file(b.k), auth); return reply(200, {}); }
    if (b.op === 'commit') {
      // Only replace the list this device read, so two devices can't undo each other.
      try { await save(auth, INDEX, JSON.stringify(b.items), b.etag ? { allowOverwrite: true, ifMatch: b.etag } : { allowOverwrite: false }); return reply(200, {}); }
      catch (e) { if (e instanceof BlobPreconditionFailedError || (!b.etag && await read(auth, INDEX))) return reply(409, { error: 'changed' }); throw e; }
    }
    return reply(400, { error: 'request' });
  } catch (e) { console.error(e); return reply(503, { error: 'storage' }); }
}
