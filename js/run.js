// The live run: location, clock, wake lock and crash-safe saving.
import { Tracker } from './geo.js';
import * as db from './db.js';
export const run = { t: new Tracker(), fix: null, signal: 'finding', awake: null, note: '' };
let watch = null, lock = null, saved = 0;
const tell = (what) => dispatchEvent(new CustomEvent('run', { detail: what }));

export function locate() {
  if (watch != null) return;
  if (!navigator.geolocation) { run.signal = 'none'; return tell('fix'); }
  watch = navigator.geolocation.watchPosition((p) => {
    const c = p.coords, f = { lng: c.longitude, lat: c.latitude, acc: c.accuracy, spd: Number.isFinite(c.speed) ? c.speed : null, t: Date.now() };
    run.fix = f; run.signal = c.accuracy <= 35 ? 'good' : 'weak';
    const r = run.t.add(f); if (r === 'moved' && Date.now() - saved > 5000) save();
    tell(r === 'moved' ? 'moved' : 'fix');
  }, (e) => {
    run.signal = e.code === 1 ? 'denied' : 'finding';
    if (e.code === 1) { navigator.geolocation.clearWatch(watch); watch = null; }
    tell('fix');
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
export function unlocate() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; run.signal = 'finding'; run.fix = null; }

const active = () => ['running', 'paused'].includes(run.t.status);
async function keepAwake() {
  if (run.t.status !== 'running' || document.hidden || lock) return;
  try { lock = await navigator.wakeLock.request('screen'); run.awake = true; lock.addEventListener('release', () => { lock = null; }); if (run.t.status !== 'running') lock.release(); } catch { run.awake = false; }
  tell('fix');
}
function save() { if (!active()) return; saved = Date.now(); return db.put('kv', { id: 'active', run: run.t.snapshot(saved) }).catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else keepAwake(); });
addEventListener('pagehide', save);

export function start() { run.t = new Tracker(); run.note = ''; run.t.start(Date.now()); navigator.storage?.persist?.(); if (run.fix && Date.now() - run.fix.t < 4000) run.t.add({ ...run.fix, t: Date.now() }); keepAwake(); save(); tell('state'); }
export function pause() { run.t.pause(Date.now()); lock?.release(); save(); tell('state'); }
export function resume() { run.note = ''; run.t.resume(Date.now()); locate(); keepAwake(); save(); tell('state'); }
export async function finish() {
  run.t.pause(Date.now()); lock?.release();
  const t = run.t, r = { id: t.id, startedAt: t.startedAt, secs: t.seconds(Date.now()), dist: t.dist, top: t.top, gapS: t.gapS, points: t.points, place: '', friends: [], feel: -1, hurt: 0, where: [], gear: [], notes: [], loved: false, saved: false };
  await db.put('runs', r); await discard(); return r;
}
export async function discard() { lock?.release(); run.t = new Tracker(); unlocate(); await db.del('kv', 'active'); tell('state'); }
// If the phone closed the app mid-run, bring the run back paused.
export async function restore() {
  const a = await db.get('kv', 'active'); if (!a) return false;
  run.t = new Tracker(a.run); run.t.status = 'paused'; run.t.speed = 0;
  run.note = 'The app was closed during this run. Everything up to then is saved. Resume or finish when you’re ready.'; return true;
}
