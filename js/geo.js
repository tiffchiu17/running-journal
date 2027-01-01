// Pure tracking maths: no DOM, so it can be tested with `node --test tests/*.mjs`.
// A stored point is [lng, lat, movingSeconds, speed m/s, flag, metres so far].
export const JOIN = 0, BREAK = 1, GAP = 2; // BREAK: after a pause. GAP: tracking was cut off, straight line.

const R = 6371008.8, rad = (d) => d * Math.PI / 180;
export function metres(a, b) {
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const MAX_ACC = 35;      // metres: weaker fixes are ignored
const MAX_SPEED = 12;    // m/s: faster than any runner, so a GPS jump
const GAP_S = 15;        // seconds without a fix before a stretch counts as cut off

export class Tracker {
  constructor(saved) {
    Object.assign(this, {
      id: null, startedAt: 0, points: [], dist: 0, speed: 0, top: 0, gapS: 0,
      status: 'ready', doneMs: 0, since: 0, lastFix: 0, lastMove: 0, jumps: 0, fresh: true,
    }, saved);
  }
  start(now) { this.startedAt = now; this.id = 'r' + now; this.resume(now); }
  resume(now) { this.status = 'running'; this.since = now; this.fresh = true; this.lastFix = 0; this.speed = 0; }
  pause(now) { if (this.status !== 'running') return; this.doneMs += now - this.since; this.status = 'paused'; this.speed = 0; }
  seconds(now) { return (this.doneMs + (this.status === 'running' ? Math.max(0, now - this.since) : 0)) / 1000; }
  snapshot(now) { return { ...this, doneMs: this.seconds(now) * 1000, since: now }; }

  push(f, flag) { this.points.push([+f.lng.toFixed(6), +f.lat.toFixed(6), +this.seconds(f.t).toFixed(1), +this.speed.toFixed(2), flag, +this.dist.toFixed(1)]); }

  // f: {lng, lat, acc, spd (m/s or null), t (ms)}. Returns 'weak', 'skip', 'still' or 'moved'.
  add(f) {
    if (this.status !== 'running') return 'skip';
    if (!(f.acc <= MAX_ACC)) return 'weak';
    if (f.t < this.since) return 'skip'; // a cached position from before start
    const last = this.points.at(-1), here = [f.lng, f.lat];
    if (this.fresh || !last) {
      this.fresh = false; this.lastFix = this.lastMove = f.t; this.speed = f.spd > 0 ? f.spd : 0;
      this.push(f, BREAK); return 'moved';
    }
    if (f.t <= this.lastFix) return 'skip';
    const d = metres(last, here), quiet = (f.t - this.lastFix) / 1000, cut = quiet > GAP_S;
    const dt = (f.t - (cut ? this.lastFix : this.lastMove)) / 1000;
    // Allow for the error circle, so a slow start with a wobbly fix isn't thrown away.
    if (Math.max(0, d - f.acc) / dt > MAX_SPEED) {
      if (++this.jumps < 4) return 'skip';
      this.jumps = 0; this.lastFix = this.lastMove = f.t; this.speed = 0; // we really are somewhere else
      this.push(f, BREAK); return 'moved';
    }
    this.jumps = 0; this.lastFix = f.t;
    const step = Math.min(10, Math.max(4, f.acc * .5)); // below this it is GPS wobble
    const mix = (v) => { this.speed += (Math.min(v, MAX_SPEED) - this.speed) * .35; };
    const has = f.spd != null && f.spd >= 0;
    if (d < step) {
      if (has) mix(f.spd);
      else if (f.t - this.lastMove > 6000) this.speed = 0;
      if (this.speed < .3) this.speed = 0;
      return 'still';
    }
    this.dist += d;
    if (cut) this.gapS += quiet; else { mix(has ? f.spd : d / dt); if (f.acc <= 20 && this.points.length > 3) this.top = Math.max(this.top, this.speed); }
    this.lastMove = f.t;
    this.push(f, cut ? GAP : JOIN);
    return 'moved';
  }
}

// Per-kilometre splits: [{km, secs, part}], the last one may be a part kilometre.
export function splits(points, total, secs) {
  const out = []; let mark = 0, n = 1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    while (b[5] >= n * 1000) {
      const k = (n * 1000 - a[5]) / (b[5] - a[5] || 1), t = a[2] + (b[2] - a[2]) * k;
      out.push({ km: n, secs: t - mark, part: 1 }); mark = t; n++;
    }
  }
  const rest = (total - (n - 1) * 1000) / 1000;
  if (rest > .05) out.push({ km: n, secs: secs - mark, part: rest });
  return out;
}

export function bounds(list) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const p of list) { w = Math.min(w, p[0]); e = Math.max(e, p[0]); s = Math.min(s, p[1]); n = Math.max(n, p[1]); }
  return [[w, s], [e, n]];
}
// Lines split wherever the run was paused.
export function lines(points) {
  const out = []; for (const p of points) { if (p[4] === BREAK || !out.length) out.push([]); out.at(-1).push([p[0], p[1]]); }
  return out.filter((l) => l.length > 1);
}

export const clock = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const km = (m) => (m / 1000).toFixed(2);
export const pace = (m, s) => m < 50 ? '–' : clock(s / (m / 1000));
export const kmh = (ms) => (ms * 3.6).toFixed(1);
