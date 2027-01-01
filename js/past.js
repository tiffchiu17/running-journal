// Runs from before the app: read from GPX/TCX files, or filled in by hand with an optional drawn route.
import { metres, BREAK, JOIN } from './geo.js';
const blank = { top: 0, gapS: 0, place: '', friends: [], feel: -1, hurt: 0, where: [], gear: [], notes: [], loved: false };

// tracks: lists of {lng, lat, t (ms)}. Long stops don't count towards the time.
export function fromFixes(tracks) {
  const points = []; let dist = 0, secs = 0, top = 0, start = 0;
  for (const tr of tracks) {
    let last = null, win = [];
    for (const f of tr) {
      if (!Number.isFinite(f.lng) || !Number.isFinite(f.lat) || Math.abs(f.lat) > 90 || Math.abs(f.lng) > 180 || !Number.isFinite(f.t)) continue;
      const put = (v, flag) => points.push([+f.lng.toFixed(6), +f.lat.toFixed(6), +secs.toFixed(1), +v.toFixed(2), flag, +dist.toFixed(1)]);
      if (!last) { start ||= f.t; last = f; win = [[secs, dist]]; put(0, BREAK); continue; }
      const dt = (f.t - last.t) / 1000, d = metres([last.lng, last.lat], [f.lng, f.lat]);
      if (dt <= 0 || d / dt > 12 || (d < 4 && dt < 10)) continue;
      const stopped = dt >= 10 && d / dt < .5;
      if (!stopped) secs += dt; dist += d; last = f;
      win.push([secs, dist]); while (win.length > 2 && secs - win[0][0] > 15) win.shift();
      const v = stopped ? 0 : (dist - win[0][1]) / (secs - win[0][0] || 1);
      if (secs - win[0][0] >= 8) top = Math.max(top, v);
      put(v, JOIN);
    }
  }
  return dist < 50 || secs < 10 ? null : { ...blank, id: 'r' + start, startedAt: start, secs, dist, top, points, saved: true };
}

export async function readFile(file) {
  const gz = /\.gz$/i.test(file.name), text = (gz ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await file.text()).trim();
  const doc = new DOMParser().parseFromString(text, 'text/xml'), all = (el, n) => [...el.getElementsByTagNameNS('*', n)], val = (el, n) => all(el, n)[0]?.textContent;
  if (doc.querySelector('parsererror')) return null;
  const num = (v) => v == null || v === '' ? NaN : +v;
  const gpx = all(doc, 'trkseg').map((s) => all(s, 'trkpt').map((p) => ({ lng: num(p.getAttribute('lon')), lat: num(p.getAttribute('lat')), t: Date.parse(val(p, 'time')) })));
  return fromFixes(gpx.length ? gpx : [all(doc, 'Trackpoint').map((p) => ({ lng: num(val(p, 'LongitudeDegrees')), lat: num(val(p, 'LatitudeDegrees')), t: Date.parse(val(p, 'Time')) }))]);
}

export const length = (taps) => taps.reduce((a, p, i) => i ? a + metres(taps[i - 1], p) : 0, 0);
// Fills in a point every 20 m and stretches the drawn line to the distance and time entered.
export function fromTaps(taps, dist, secs) {
  const total = length(taps); if (taps.length < 2 || !total) return [];
  const out = [], v = +(dist / secs).toFixed(2); let run = 0;
  const put = (x, y, d, flag) => out.push([+x.toFixed(6), +y.toFixed(6), +(d / total * secs).toFixed(1), v, flag, +(d / total * dist).toFixed(1)]);
  put(...taps[0], 0, BREAK);
  for (let i = 1; i < taps.length; i++) { const a = taps[i - 1], b = taps[i], l = metres(a, b), n = Math.max(1, Math.ceil(l / 20)); for (let j = 1; j <= n; j++) put(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, run + l * j / n, JOIN); run += l; }
  return out;
}
export const byHand = (id, v) => ({ ...blank, id, past: true, saved: false, ...v });
