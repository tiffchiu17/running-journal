import test from 'node:test'; import assert from 'node:assert/strict';
import { Tracker, splits, metres, lines, GAP, clock } from '../js/geo.js';
const LAT = 22.307, M = 1 / 111195, K = 1 / (111195 * Math.cos(LAT * Math.PI / 180));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const T0 = 1e12;
// Runs east at v m/s; the GPS error drifts slowly, as a phone's does.
function go(tr, { from = 0, secs, v, acc = 6, noise = 2, spd = true, t = T0, x0 = 0 }) {
  let ex = 0, ey = 0, x = x0;
  for (let i = 1; i <= secs; i++) { x += v; ex = ex * .95 + gauss() * noise * .31; ey = ey * .95 + gauss() * noise * .31;
    tr.add({ lng: 114.26 + (x + ex) * K, lat: LAT + ey * M, acc, spd: spd ? Math.max(0, v + gauss() * .15) : null, t: t + (from + i) * 1000 }); }
  return x;
}
const begin = () => { const t = new Tracker(); t.start(T0); return t; };
test('distance and speed on a noisy 30 min run', () => { for (const spd of [true, false]) { const t = begin(); go(t, { secs: 1800, v: 2.9, spd }); const err = t.dist / 5220 - 1; assert.ok(Math.abs(err) < .03, `off by ${(err * 100).toFixed(1)}%`); assert.ok(Math.abs(t.speed - 2.9) < .5, `speed ${t.speed}`); assert.ok(t.top < 4.5, `top ${t.top}`); } });
test('standing still adds almost nothing and speed falls to 0', () => { const t = begin(); const x = go(t, { secs: 60, v: 3 }); const d = t.dist; go(t, { from: 60, secs: 300, v: 0, x0: x, spd: false }); assert.ok(t.dist - d < 40, `crept ${t.dist - d} m`); assert.ok(t.speed < .8); });
test('weak fixes and jumps are ignored', () => { const t = begin(); const x = go(t, { secs: 60, v: 3 }); const d = t.dist; assert.equal(t.add({ lng: 114.26, lat: LAT, acc: 80, spd: 3, t: T0 + 61000 }), 'weak'); assert.equal(t.add({ lng: 114.26 + (x + 900) * K, lat: LAT, acc: 8, spd: 3, t: T0 + 62000 }), 'skip'); assert.equal(t.dist, d); });
test('pause stops the clock and the distance', () => { const t = begin(); const x = go(t, { secs: 100, v: 3 }); t.pause(T0 + 100000); const d = t.dist; go(t, { from: 100, secs: 60, v: 3, x0: x }); assert.equal(t.dist, d); t.resume(T0 + 200000); go(t, { from: 200, secs: 100, v: 3, x0: x + 300 }); assert.equal(t.seconds(T0 + 300000), 200); assert.ok(Math.abs(t.dist - 600) < 25, t.dist); assert.equal(lines(t.points).length, 2); });
test('a cut-off stretch is joined by a straight line and flagged', () => { const t = begin(); const x = go(t, { secs: 60, v: 3 }); go(t, { from: 180, secs: 60, v: 3, x0: x + 360 }); assert.ok(t.points.some((p) => p[4] === GAP)); assert.ok(t.gapS > 100); assert.ok(Math.abs(t.dist - 720) < 30, t.dist); });
test('splits add up to the run', () => { const t = begin(); go(t, { secs: 1200, v: 3 }); const s = splits(t.points, t.dist, 1200); assert.equal(s.length, 4); assert.ok(Math.abs(s[0].secs - 333) < 15); assert.ok(Math.abs(s.reduce((a, b) => a + b.secs, 0) - 1200) < .01); });
test('a saved run picks up where it stopped', () => { const t = begin(); go(t, { secs: 60, v: 3 }); const u = new Tracker(JSON.parse(JSON.stringify(t.snapshot(T0 + 60000)))); assert.equal(Math.round(u.seconds(T0 + 60000)), 60); assert.equal(u.dist, t.dist); });
test('formats', () => { assert.equal(clock(1792), '29:52'); assert.equal(clock(3725), '1:02:05'); assert.ok(Math.abs(metres([0, 0], [0, 1]) - 111195) < 5); });
